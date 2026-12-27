import { createBifStore } from "../server/bif-store.js";
import { createBifGitHubSync } from "../server/bif-sync.js";

const directory = process.env.BIF_DATA_DIR || "/var/lib/jojo-hbr2-agent/bifurcacao";
const store = createBifStore(directory);
await store.init();
const sync = createBifGitHubSync({ store });
const result = await sync.syncPending();
process.stdout.write(JSON.stringify(result) + "\n");
if (result.failed > 0) process.exitCode = 1;
