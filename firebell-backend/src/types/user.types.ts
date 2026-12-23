import type { Team } from "./team.types.ts";

export interface BasicUser {
  firstName: string;
  lastName: string;
  email: string;
  displayName?: string;
  middleName?: string;
  teams?: Team[];
}

export interface UserMongo extends BasicUser {
  _id: string;
  __v: number;
}

export interface User extends BasicUser {
  id: string;
}
