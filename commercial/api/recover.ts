import { db } from "./db";
import { reset } from "./reset";
const [login, scope, ticket] = process.argv.slice(2);
reset(login, scope, ticket, process.env.KX_PASSWORD).finally(() =>
  db.$disconnect(),
);
