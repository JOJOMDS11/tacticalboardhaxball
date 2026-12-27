import { createHash } from "node:crypto";

function blobSha(content) {
  const bytes = Buffer.from(content, "utf8");
  return createHash("sha1").update("blob " + bytes.length + "\0").update(bytes).digest("hex");
}
function encodePath(value) { return value.split("/").map(encodeURIComponent).join("/"); }

export function createBifGitHubSync({ store, env = process.env, fetchImpl = fetch }) {
  const repository = String(env.BIF_ARCHIVE_GITHUB_REPOSITORY || "");
  const branch = String(env.BIF_ARCHIVE_GITHUB_BRANCH || "main");
  const token = String(env.BIF_ARCHIVE_GITHUB_TOKEN || "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw new Error("invalid_private_archive_repository");
  if (token.length < 20) throw new Error("private_archive_token_not_configured");
  const headers = { Authorization:"Bearer " + token, Accept:"application/vnd.github+json", "X-GitHub-Api-Version":"2022-11-28" };
  const base = "https://api.github.com/repos/" + repository + "/contents/";

  async function readRemote(filePath) {
    const response = await fetchImpl(base + encodePath(filePath) + "?ref=" + encodeURIComponent(branch), { headers });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error("github_read_failed_" + response.status);
    const data = await response.json();
    const encoded = String(data.content || "").replace(/\s/g, "");
    return { sha:data.sha, content:Buffer.from(encoded,"base64").toString("utf8") };
  }

  async function pushVote(vote) {
    const filePath = "hbr2-bifurcacao/votes/" + vote.voteId + ".json";
    const content = JSON.stringify(vote) + "\n";
    const expectedSha = blobSha(content);
    const response = await fetchImpl(base + encodePath(filePath), {
      method:"PUT",
      headers:{ ...headers, "Content-Type":"application/json" },
      body:JSON.stringify({ message:"archive(hbr2): preserve confirmed bifurcation vote " + vote.voteId,
        content:Buffer.from(content,"utf8").toString("base64"), branch })
    });
    if (response.ok) {
      const verified = await readRemote(filePath);
      if (!verified || verified.sha !== expectedSha || verified.content !== content) throw new Error("github_archive_verification_failed");
      await store.markVoteSynced(vote.voteId,{ repository, branch, blobSha:verified.sha });
      return "uploaded";
    }
    if (response.status === 409 || response.status === 422) {
      const existing = await readRemote(filePath);
      if (existing && existing.sha === expectedSha && existing.content === content) {
        await store.markVoteSynced(vote.voteId,{ repository, branch, blobSha:existing.sha, reconciled:true });
        return "already_present";
      }
      throw new Error("archive_conflict_never_overwrite_existing_vote");
    }
    throw new Error("github_archive_write_failed_" + response.status);
  }

  async function syncPending() {
    const pending = await store.listUnsyncedVotes();
    const result = { attempted:pending.length, uploaded:0, alreadyPresent:0, failed:0, errors:[] };
    for (const vote of pending) {
      try {
        const status = await pushVote(vote);
        if (status === "uploaded") result.uploaded++;
        else result.alreadyPresent++;
      } catch (error) {
        result.failed++;
        result.errors.push({ voteId:vote.voteId, error:String(error.message || error).slice(0,160) });
      }
    }
    return result;
  }
  return { syncPending };
}
