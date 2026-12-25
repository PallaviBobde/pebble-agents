import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge, Button, Card, CardHeader, Field } from "@/components/ui";
import { useSettings } from "@/stores/settings";

/** The Groq key that turns phone voice notes into text. */
export function VoiceSetup() {
  const voiceKey = useSettings((s) => s.voiceKey);
  const [voice, setVoice] = useState("");
  return (
    <Card>
      <CardHeader
        title="Voice requests"
        hint="Send voice notes to a paired Discord or Telegram bot. Groq Whisper transcribes the audio in the cloud. You approve the transcript before Forge acts."
        action={voiceKey && <Badge tone="success">Enabled</Badge>}
      />
      {voiceKey ? (
        <Button onClick={() => useSettings.setState({ voiceKey: undefined })}>Disable voice and remove key</Button>
      ) : (
        <div className="space-y-3">
          <Field label="Groq API key" hint="Stored on this device. Groq usage limits or charges may apply.">
            <input
              className="input"
              aria-label="Groq API key"
              type="password"
              autoComplete="off"
              placeholder="Enter your key"
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
            />
          </Field>
          <Button
            variant="primary"
            disabled={!voice.trim()}
            onClick={() => {
              useSettings.setState({ voiceKey: voice.trim() });
              setVoice("");
            }}
          >
            Enable voice
          </Button>
        </div>
      )}
      <p className="mt-4 border-t border-border pt-4 text-[13px] text-ink-2">
        Pair a bot and turn on remote control in{" "}
        <Link className="text-brand underline underline-offset-2" to="/remote">
          Remote
        </Link>
        . Send a single voice note without a caption.
      </p>
    </Card>
  );
}
