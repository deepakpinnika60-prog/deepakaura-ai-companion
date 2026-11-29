import { useEffect, useState, type ComponentType } from "react";
import { Button } from "@/components/ui/button";
import { AuraLogo } from "@/components/AuraMark";
import { loadPrefs, PREFS_EVENT } from "@/lib/auraPrefs";

export type HomePrompt = {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  sub: string;
  prompt: string;
};

/** Time-of-day greeting used on the new-chat screen. */
export function greetingFor(hour: number): string {
  if (hour < 5) return "Up late";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

type Props = { name: string; prompts: HomePrompt[]; busy: boolean; onPrompt: (prompt: string) => void };

/**
 * New-chat home, deliberately quiet and product-like.
 * Phones: left-aligned greeting and a 2x2 suggestion grid anchored right above the docked composer.
 * Laptops (lg+): the composer itself sits mid-screen (see the composer form in routes/index.tsx);
 * the greeting is pinned just above it and suggestion pills just below, using the same horizontal frame.
 */
export function HomeScreen({ name, prompts, busy, onPrompt }: Props) {
  const [greet, setGreet] = useState("Hello");
  const [show, setShow] = useState(true);

  useEffect(() => {
    setGreet(greetingFor(new Date().getHours()));
    const read = () => setShow(loadPrefs().homeSuggestions);
    read();
    window.addEventListener(PREFS_EVENT, read);
    return () => window.removeEventListener(PREFS_EVENT, read);
  }, []);

  const who = name || "there";
  const items = show ? prompts : [];

  return (
    <section aria-label="New chat" className="aura-home relative flex w-full flex-1 flex-col items-center">
      {/* Phone & tablet: one block anchored just above the composer, all within thumb reach */}
      <div className="flex w-full max-w-md flex-1 flex-col justify-end lg:hidden">
        <div className="aura-rise text-left">
          <h1 className="max-w-full break-words font-serif text-[36px] font-normal leading-[1.02] tracking-tight text-foreground">
            {greet},<br /><span className="text-primary">{who}</span>
          </h1>
          <p className="mt-2.5 text-[15px] text-muted-foreground">How can I help you today?</p>
        </div>
        {items.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            {items.map(({ icon: Icon, label, sub, prompt }, i) => (
              <Button variant="ghost" key={label + sub} type="button" disabled={busy} onClick={() => onPrompt(prompt)} style={{ animationDelay: `${60 + i * 40}ms` }} className="aura-suggest aura-rise h-auto flex-col items-start justify-start gap-0 whitespace-normal">
                <Icon className="h-[17px] w-[17px] text-aura" strokeWidth={1.7} />
                <span className="mt-3 block break-words text-[14px] font-medium text-foreground">{label}</span>
                <span className="mt-0.5 block break-words text-[12px] text-muted-foreground">{sub}</span>
              </Button>
            ))}
          </div>
        )}
      </div>

      {/* Laptop: framed exactly like the composer */}
      <div className="aura-desk-frame bottom-[calc(50dvh+68px)] hidden flex-col items-center text-center lg:flex">
        <div className="aura-rise flex flex-col items-center">
          <AuraLogo size={40} variant="home" />
          <h1 className="mt-5 max-w-full break-words font-serif text-[44px] font-normal leading-[1.05] tracking-tight text-foreground">
            {greet}, <span className="text-primary">{who}</span>
          </h1>
          <p className="aura-desk-sub mt-2 text-[15.5px] text-muted-foreground">How can I help you today?</p>
        </div>
      </div>
      {items.length > 0 && (
        <div className="aura-desk-frame top-[calc(50dvh+84px)] hidden flex-wrap justify-center gap-2 lg:flex">
          {items.map(({ icon: Icon, label, prompt }, i) => (
            <Button variant="ghost" key={label} type="button" disabled={busy} onClick={() => onPrompt(prompt)} style={{ animationDelay: `${80 + i * 50}ms` }} className="aura-pill aura-rise h-auto font-normal">
              <Icon className="h-[15px] w-[15px] text-aura" strokeWidth={1.7} />
              {label}
            </Button>
          ))}
        </div>
      )}
    </section>
  );
}
