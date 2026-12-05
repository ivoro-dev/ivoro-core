import { Chip } from "@/components/ui/form";
import type { Login } from "../queries";

export function LoginStatus({ login }: { login: Login | undefined }) {
  if (!login) return <Chip>No login</Chip>;
  if (login.disabled_at) return <Chip tone="danger">Disabled</Chip>;
  if (login.locked_until && new Date(login.locked_until) > new Date()) return <Chip tone="danger">Locked</Chip>;
  if (login.must_change_passcode) return <Chip tone="accent">New passcode not set yet</Chip>;
  return <Chip tone="success">Active</Chip>;
}
