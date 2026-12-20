import { useJson } from "./api";

export function Instructions() {
  const { data, error } = useJson<{ instructions: string }>(
    "/api/instructions",
    0,
  );

  if (!data) {
    return error ? (
      <p role="alert">Could not load the instructions. {error}</p>
    ) : (
      <p>Loading the instructions...</p>
    );
  }

  return (
    <section className="panel">
      <h1>Agent instructions</h1>
      <p className="muted">
        Read only. The agent reads these, with the policy wording, before it
        works each claim.
      </p>
      <pre className="instructions">{data.instructions}</pre>
    </section>
  );
}
