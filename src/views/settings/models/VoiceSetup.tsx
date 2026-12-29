import { useState } from "react";
import { Badge, Button, Card, CardHeader, Field } from "@/components/ui";
import { useSettings } from "@/stores/settings";
import { PhoneHint } from "./LocalVoice";

/** The Groq key that turns phone voice notes into text. */
export function VoiceSetup() {
  const voiceKey = useSettings((s) => s.voiceKey);
  const [voice, setVoice] = useState("");
  return (
    <Card>
      <CardHeader
        title="Cloud voice"
        hint="Groq turns your voice notes into text on its computers. You check the words before anything happens."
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
              useSettings.setState({
                voiceKey: voice.trim(),
                localMedia: { ...useSettings.getState().localMedia, voice: undefined },
              });
              setVoice("");
            }}
          >
            Enable voice
          </Button>
        </div>
      )}
      <PhoneHint />
    </Card>
  );
}
