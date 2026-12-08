// The welcome message Danish sends a new client. Pure. The passcode is never in it: it goes in a separate message.

export function welcomeMessage({ displayName, username, portalUrl }: { displayName: string; username: string; portalUrl: string }) {
  const first = displayName.trim().split(/\s+/)[0] || "there";
  return [
    `Hi ${first},`,
    "",
    "Your Ivoro client portal is ready. It's where you'll see progress on your project, approve things, send us files and see what we need from you.",
    "",
    `Link: ${portalUrl}`,
    `Username: ${username}`,
    "",
    "I'm sending your passcode in a separate message. You'll be asked to choose your own the first time you log in.",
    "",
    "If anything looks off or you get stuck, just reply here.",
  ].join("\n");
}
