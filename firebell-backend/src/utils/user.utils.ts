import type { User, UserMongo } from "../types/user.types.ts";

export const getUserResponseObject = (user: UserMongo): User => {
  const { _id: id, __v, ...rest } = user;

  return {
    id,
    ...rest,
  };
};

export const formatUserResponse = (users: UserMongo[]): User[] => {
  return users.map(getUserResponseObject);
};
