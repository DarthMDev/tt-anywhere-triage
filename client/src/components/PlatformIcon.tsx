import { Globe, HelpCircle, Monitor, Smartphone } from "lucide-react";
import type { ClientPlatform } from "@tt-triage/shared";
import { PLATFORM_LABELS } from "../lib/format.ts";

interface PlatformIconProps {
  platform: ClientPlatform;
  className?: string;
}

export function PlatformIcon({ platform, className = "h-3.5 w-3.5" }: PlatformIconProps) {
  const title = PLATFORM_LABELS[platform];
  switch (platform) {
    case "ios_safari":
      return (
        <span title={title} className="inline-flex items-center text-sky-400">
          <Smartphone className={className} />
        </span>
      );
    case "android_webview":
      return (
        <span title={title} className="inline-flex items-center text-emerald-400">
          <Smartphone className={className} />
        </span>
      );
    case "desktop_electron":
      return (
        <span title={title} className="inline-flex items-center text-violet-400">
          <Monitor className={className} />
        </span>
      );
    case "web_browser":
      return (
        <span title={title} className="inline-flex items-center text-zinc-300">
          <Globe className={className} />
        </span>
      );
    default:
      return (
        <span title={title} className="inline-flex items-center text-zinc-500">
          <HelpCircle className={className} />
        </span>
      );
  }
}
