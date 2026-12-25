//! Discord bot: poll a channel, post replies and files, plus plain webhooks.

use super::files::{build_multipart, read_file_capped};
use super::*;

/// Start polling a Discord channel with a bot token. Only messages posted
/// after the poller starts are delivered (no history replay). The webview
/// applies the current reply preference after handling approval commands.
#[tauri::command]
pub async fn discord_start(
    app: tauri::AppHandle,
    state: State<'_, ChannelState>,
    channel_id: String,
    token: String,
    discord_channel_id: String,
) -> Result<BotInfo, String> {
    if token.trim().is_empty() {
        return Err("Missing Discord bot token.".into());
    }
    if discord_channel_id.trim().is_empty() {
        return Err("Missing Discord channel ID.".into());
    }
    let auth = format!("Bot {}", token.trim());

    // Validate the token up front and learn the bot's own user id, so we can
    // ignore its replies and implement mention-only triggering.
    let me = {
        let auth = auth.clone();
        tauri::async_runtime::spawn_blocking(move || -> Result<BotInfo, String> {
            let resp = ureq_agent()
                .get(&format!("{}/users/@me", discord_api()))
                .set("Authorization", &auth)
                .call()
                .map_err(|e| format!("Discord rejected the bot token: {e}"))?;
            let json: serde_json::Value =
                serde_json::from_str(&resp.into_string().unwrap_or_default()).unwrap_or_default();
            Ok(BotInfo {
                id: json["id"].as_str().unwrap_or("").into(),
                username: json["username"].as_str().unwrap_or("").into(),
            })
        })
        .await
        .map_err(|e| e.to_string())??
    };
    let bot_id = me.id.clone();

    let stop = {
        let mut running = state.running.lock().unwrap();
        if running.contains_key(&channel_id) {
            return Ok(me); // already running
        }
        let flag = Arc::new(AtomicBool::new(true));
        running.insert(channel_id.clone(), flag.clone());
        flag
    };

    std::thread::spawn(move || {
        let agent = ureq_agent();
        // Unknown until the baseline request works. Guessing 0 after a failed
        // one would replay, and re-run, the channel's old messages.
        let mut baseline = newest_message(&agent, &auth, &discord_channel_id);

        // ponytail: REST polling every 3s, move to the Gateway websocket if
        // latency or rate limits ever matter.
        while stop.load(Ordering::Relaxed) {
            std::thread::sleep(Duration::from_secs(3));
            let Some(last_id) = baseline.as_mut() else {
                baseline = newest_message(&agent, &auth, &discord_channel_id);
                continue;
            };
            let url = format!(
                "{}/channels/{discord_channel_id}/messages?after={last_id}&limit=50",
                discord_api()
            );
            let Ok(resp) = agent.get(&url).set("Authorization", &auth).call() else {
                continue;
            };
            let body = resp.into_string().unwrap_or_default();
            let Ok(json) = serde_json::from_str::<serde_json::Value>(&body) else {
                continue;
            };
            let Some(messages) = json.as_array() else { continue };
            // Stopped while the request was in flight: nothing more may run.
            if !stop.load(Ordering::Relaxed) {
                break;
            }

            // Discord returns newest first; process oldest first.
            for msg in messages.iter().rev() {
                if let Some(id) = msg
                    .get("id")
                    .and_then(|v| v.as_str())
                    .and_then(|s| s.parse::<u64>().ok())
                {
                    *last_id = id.max(*last_id);
                }
                if let Some(inbound) = discord_inbound(&channel_id, &discord_channel_id, &bot_id, msg) {
                    let _ = app.emit("channel://message", inbound);
                }
            }
        }
    });

    Ok(me)
}

/// Newest message id in the channel (0 when it is empty); `None` if unknown.
fn newest_message(agent: &ureq::Agent, auth: &str, channel: &str) -> Option<u64> {
    let body = agent
        .get(&format!("{}/channels/{channel}/messages?limit=1", discord_api()))
        .set("Authorization", auth)
        .call()
        .ok()?
        .into_string()
        .ok()?;
    let json: serde_json::Value = serde_json::from_str(&body).ok()?;
    match json.as_array()?.first() {
        Some(message) => message["id"].as_str()?.parse().ok(),
        None => Some(0),
    }
}

fn discord_inbound(
    channel_id: &str,
    discord_channel_id: &str,
    bot_id: &str,
    msg: &serde_json::Value,
) -> Option<InboundMessage> {
    // Never react to bots (including ourselves) — avoids reply loops.
    if msg["author"]["bot"].as_bool() == Some(true) {
        return None;
    }
    let mentioned = msg["mentions"]
        .as_array()
        .is_some_and(|list| list.iter().any(|user| user["id"].as_str() == Some(bot_id)));
    // Strip the bot's own mention so the agent sees just the request.
    let text = msg["content"]
        .as_str()
        .unwrap_or("")
        .replace(&format!("<@{bot_id}>"), "")
        .replace(&format!("<@!{bot_id}>"), "")
        .trim()
        .to_string();
    let files: Vec<FileRef> = msg["attachments"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|att| {
                    Some(FileRef {
                        voice: att.get("waveform").is_some()
                            && att["content_type"].as_str().is_some_and(|v| v.starts_with("audio/")),
                        file_ref: att["url"].as_str()?.into(),
                        name: att["filename"].as_str().unwrap_or("attachment").into(),
                    })
                })
                .collect()
        })
        .unwrap_or_default();
    if text.is_empty() && files.is_empty() {
        return None;
    }
    Some(InboundMessage {
        channel_id: channel_id.into(),
        chat_id: discord_channel_id.into(),
        sender_id: msg["author"]["id"].as_str()?.into(),
        from: msg["author"]["username"].as_str().unwrap_or("user").into(),
        text,
        kind: "message".into(),
        mentioned: Some(mentioned),
        files,
    })
}

/// Post a message to a Discord channel as the bot (two-way channel replies).
/// Long replies are split across messages. Returns the last message's id.
#[tauri::command]
pub async fn discord_send_bot(token: String, channel_id: String, text: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq_agent();
        let mut last = String::new();
        for chunk in chunk_text(&text, DISCORD_CHUNK) {
            let resp = agent
                .post(&format!("{}/channels/{channel_id}/messages", discord_api()))
                .set("Authorization", &format!("Bot {}", token.trim()))
                .send_json(ureq::json!({ "content": chunk, "allowed_mentions": { "parse": [] } }))
                .map_err(|e| redact(e, &token))?;
            let json: serde_json::Value =
                serde_json::from_str(&resp.into_string().unwrap_or_default()).unwrap_or_default();
            last = json["id"]
                .as_str()
                .filter(|id| !id.is_empty())
                .ok_or("Discord did not confirm delivery.")?
                .to_string();
        }
        Ok(last)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Post a message to a Discord channel via an incoming webhook URL.
#[tauri::command]
pub async fn discord_send(webhook: String, text: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let agent = ureq_agent();
        for chunk in chunk_text(&text, DISCORD_CHUNK) {
            agent
                .post(&webhook)
                .send_json(ureq::json!({ "content": chunk, "allowed_mentions": { "parse": [] } }))
                .map_err(|e| redact(e, &webhook))?;
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Upload a local file to a Discord channel as an attachment (bot token).
/// Used by the `send_file` agent tool when a conversation arrived over Discord.
#[tauri::command]
pub async fn discord_send_file(token: String, channel_id: String, path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let (bytes, filename) = read_file_capped(&path)?;
        let (body, content_type) = build_multipart(&[], "files[0]", &filename, &bytes);
        ureq_agent()
            .post(&format!("{}/channels/{channel_id}/messages", discord_api()))
            .set("Authorization", &format!("Bot {}", token.trim()))
            .set("Content-Type", &content_type)
            .send_bytes(&body)
            .map_err(|e| redact(format!("discord file send failed: {e}"), &token))?;
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `FORGE_DISCORD_API` is process-wide, so these two tests must not overlap.
    static API_ENV: std::sync::Mutex<()> = std::sync::Mutex::new(());

    /// A throwaway HTTP server that answers every request with one canned body,
    /// so the real ureq call path is exercised without reaching Discord.
    fn serve_once(status: u16, body: &'static str) -> (String, std::thread::JoinHandle<String>) {
        let server = tiny_http::Server::http("127.0.0.1:0").expect("bind");
        let port = server.server_addr().to_ip().expect("ip").port();
        let handle = std::thread::spawn(move || {
            let mut req = server.recv().expect("request");
            let mut seen = format!("{} {}", req.method(), req.url());
            let mut buf = String::new();
            {
                let _ = req.as_reader().read_to_string(&mut buf);
            }
            seen.push('\n');
            seen.push_str(&buf);
            let resp = tiny_http::Response::from_string(body).with_status_code(status);
            req.respond(resp).expect("respond");
            seen
        });
        (format!("http://127.0.0.1:{port}"), handle)
    }

    #[test]
    fn discord_send_file_never_prints_the_bot_token() {
        let _env = API_ENV.lock().unwrap_or_else(|e| e.into_inner());
        // A server that answers 500 fast: this is about the error text, not the wait.
        let (root, handle) = serve_once(500, r#"{"message":"boom"}"#);
        std::env::set_var("FORGE_DISCORD_API", &root);
        let dir = std::env::temp_dir().join(format!("forge-discord-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("note.txt");
        std::fs::write(&path, b"hello").unwrap();

        let err = tauri::async_runtime::block_on(discord_send_file(
            "SECRET-TOKEN".into(),
            "chan".into(),
            path.to_string_lossy().to_string(),
        ))
        .unwrap_err();
        assert!(err.contains("discord file send failed"), "got: {err}");
        assert!(!err.contains("SECRET-TOKEN"), "token leaked: {err}");

        let _ = std::fs::remove_dir_all(&dir);
        handle.join().unwrap();
        std::env::remove_var("FORGE_DISCORD_API");
    }

    #[test]
    fn discord_send_bot_posts_the_chunk_and_returns_its_id() {
        let _env = API_ENV.lock().unwrap_or_else(|e| e.into_inner());
        let (root, handle) = serve_once(200, r#"{"id":"9001"}"#);
        std::env::set_var("FORGE_DISCORD_API", &root);

        let id =
            tauri::async_runtime::block_on(discord_send_bot("tok".into(), "chan7".into(), "hello".into())).unwrap();
        assert_eq!(id, "9001");
        let seen = handle.join().unwrap();
        assert!(seen.starts_with("POST /channels/chan7/messages"), "got: {seen}");
        assert!(seen.contains("\"content\":\"hello\""), "got: {seen}");
        std::env::remove_var("FORGE_DISCORD_API");
    }

    #[test]
    fn a_failed_baseline_is_unknown_not_the_start_of_history() {
        let _env = API_ENV.lock().unwrap_or_else(|e| e.into_inner());
        for (status, body, want) in [
            (500, "{}", None),
            (200, "[]", Some(0)),
            (200, r#"[{"id":"77"}]"#, Some(77)),
        ] {
            let (root, handle) = serve_once(status, body);
            std::env::set_var("FORGE_DISCORD_API", &root);
            assert_eq!(newest_message(&ureq_agent(), "Bot t", "c"), want);
            handle.join().unwrap();
        }
        std::env::remove_var("FORGE_DISCORD_API");
    }

    #[test]
    fn discord_ignores_bots_and_strips_the_bot_mention() {
        let bot = serde_json::json!({ "author": { "id": "1", "bot": true }, "content": "hi" });
        assert!(discord_inbound("c", "ch", "B", &bot).is_none());

        let human = serde_json::json!({
            "author": { "id": "42", "username": "g" },
            "content": "<@B> open my notes",
            "mentions": [{ "id": "B" }],
            "attachments": []
        });
        let m = discord_inbound("c", "ch", "B", &human).unwrap();
        assert_eq!((m.text.as_str(), m.sender_id.as_str()), ("open my notes", "42"));

        let unmentioned = serde_json::json!({ "author": { "id": "42" }, "content": "hi", "mentions": [] });
        assert_eq!(m.mentioned, Some(true));
        assert_eq!(
            discord_inbound("c", "ch", "B", &unmentioned).unwrap().mentioned,
            Some(false)
        );
    }
}
