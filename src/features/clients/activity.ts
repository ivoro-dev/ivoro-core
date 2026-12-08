// Plain-words line for a portal event. Pure.

type Meta = Record<string, unknown>;
const text = (m: Meta, key: string) => (typeof m[key] === "string" ? (m[key] as string) : "");

export function describeEvent(type: string, meta: Meta): { text: string; tone: "normal" | "warn" } {
  switch (type) {
    case "login":
      return { text: "Logged in", tone: "normal" };
    case "login_failed":
      return { text: `Wrong passcode${text(meta, "reason") === "locked" ? " (login locked)" : ""}`, tone: "warn" };
    case "passcode_changed":
      return { text: "Changed their passcode", tone: "normal" };
    case "approval_decided": {
      const verb = text(meta, "decision") === "approved" ? "Approved" : "Asked for changes on";
      return { text: `${verb} "${text(meta, "title")}"`, tone: "normal" };
    }
    case "file_uploaded":
      return { text: `Uploaded ${text(meta, "name") || "a file"}`, tone: "normal" };
    case "need_sent":
      return { text: `Marked "${text(meta, "title")}" as sent`, tone: "normal" };
    default:
      return { text: type, tone: "normal" };
  }
}
