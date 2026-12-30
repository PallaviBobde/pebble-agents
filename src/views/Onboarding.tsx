import { useState } from "react";
import { useSettings } from "@/stores/settings";
import { Button, Field } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Buddy } from "@/components/BotFace";

export function OnboardingView() {
  const [name, setName] = useState("");
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-6 py-10" data-tauri-drag-region>
      <div className="welcome-panel w-full max-w-md rounded-3xl p-7 sm:p-9">
        <div className="-mt-1 flex h-44 items-end justify-center" aria-hidden>
          <Buddy name="Scout" className="h-32 w-28" />
          <Buddy name="Muse" mood="greet" says={name.trim() ? `Hi, ${name.trim()}!` : "Hi!"} className="h-40 w-36" />
          <Buddy name="Smith" className="h-32 w-28" />
        </div>
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">Welcome to Pebble Agents</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
          Your own team, ready to write, research, code and more. Come and meet them.
        </p>
        <form
          className="mt-8 space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            const settings = useSettings.getState();
            if (name.trim()) settings.setUserName(name.trim());
            settings.completeOnboarding();
          }}
        >
          <Field label="What should we call you?" hint="Optional">
            <input
              className="input"
              autoFocus
              placeholder="Ada"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Button variant="primary" type="submit" className="w-full">
            Meet the team <Icon name="chevron" size={16} />
          </Button>
        </form>
      </div>
    </div>
  );
}
