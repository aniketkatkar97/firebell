import type { User } from "./user.types.ts";

export interface Team {
  name: string;
  id: string;
  displayName?: string;
  users: User[];
}
