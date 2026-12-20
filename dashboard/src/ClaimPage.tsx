import { type Claim, type History, type Policy, useJson } from "./api";
import { DecisionBadge, StatusBadge } from "./Badge";
import { date, label, money } from "./format";

function payment(claim: Claim): string {
  if (claim.decision !== "approve") return "No payment.";
  if (claim.paid_amount !== null) return `Paid ${money(claim.paid_amount)}.`;
  if (claim.status === "waiting_for_sign_off") {
    return "The payment waits for a handler's sign-off.";
  }
  return "Not paid yet.";
}

function Decision({ claim }: Readonly<{ claim: Claim }>) {
  return (
    <section className="panel" aria-label="Decision">
      <h2>Decision</h2>
      {claim.decision ? (
        <>
          <p className="decision-line">
            <DecisionBadge decision={claim.decision} />
            <span className="mono amount">{money(claim.payout ?? 0)}</span>
          </p>
          <p>{claim.reason}</p>
          <p className="muted">Policy section: {claim.policy_section}</p>
          <p>{payment(claim)}</p>
        </>
      ) : (
        <p className="muted">The agent has not decided this claim yet.</p>
      )}
    </section>
  );
}

function TheClaim({ claim }: Readonly<{ claim: Claim }>) {
  return (
    <section className="panel" aria-label="The claim">
      <h2>The claim</h2>
      <p className="muted">
        {date(claim.incident_date)} in {claim.incident_location}
      </p>
      <blockquote className="story">{claim.story}</blockquote>

      <h3>Items</h3>
      <table>
        <tbody>
          {claim.items.map((item) => (
            <tr key={item.description}>
              <td>{item.description}</td>
              <td>{label(item.category)}</td>
              <td className="number mono">{money(item.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              Total claimed
            </th>
            <td className="number mono">{money(claim.amount_claimed)}</td>
          </tr>
        </tfoot>
      </table>

      <h3>Documents</h3>
      {claim.documents.map((document) => (
        <article key={document.name} className="document">
          <h4>
            {document.name}{" "}
            <span className="muted">{label(document.type)}</span>
          </h4>
          <p>{document.content}</p>
        </article>
      ))}
    </section>
  );
}

function ThePolicy({ policyId }: Readonly<{ policyId: string }>) {
  const { data: policy } = useJson<Policy>(`/api/policies/${policyId}`, 0);
  if (!policy) return null;
  return (
    <section className="panel" aria-label="Policy">
      <h2>
        Policy <span className="mono muted">{policy.policy_id}</span>
      </h2>
      <dl>
        <dt>Plan</dt>
        <dd>{label(policy.plan)}</dd>
        <dt>Add-ons</dt>
        <dd>
          {policy.add_ons.length
            ? policy.add_ons.map(label).join(", ")
            : "None"}
        </dd>
        <dt>Trip</dt>
        <dd>
          {policy.trip.destination}, {date(policy.trip.departs_on)} to{" "}
          {date(policy.trip.returns_on)}
        </dd>
        <dt>Trip cost</dt>
        <dd className="mono">{money(policy.trip.trip_cost)}</dd>
        <dt>Travelers</dt>
        <dd>{policy.travelers.join(", ")}</dd>
        <dt>Bought</dt>
        <dd>
          {date(policy.purchased_on)} through {policy.sold_through}
        </dd>
      </dl>
    </section>
  );
}

function TheHistory({ customerId }: Readonly<{ customerId: string }>) {
  const { data: history } = useJson<History>(
    `/api/customers/${customerId}/history`,
    0,
  );
  if (!history) return null;
  return (
    <section className="panel" aria-label="Claim history">
      <h2>Claim history</h2>
      <p className="muted">
        {history.name}, a customer since {date(history.customer_since)}
      </p>
      {history.previous_claims.length ? (
        <ul className="history">
          {history.previous_claims.map((earlier) => (
            <li key={earlier.claim_id}>
              <span className="mono">{earlier.claim_id}</span>, filed{" "}
              {date(earlier.filed_on)}: {earlier.summary}.{" "}
              {label(earlier.outcome)}, paid{" "}
              <span className="mono">{money(earlier.amount_paid)}</span>.
            </li>
          ))}
        </ul>
      ) : (
        <p>No earlier claims.</p>
      )}
    </section>
  );
}

export function ClaimPage({ claimId }: Readonly<{ claimId: string }>) {
  const { data: claim, error } = useJson<Claim>(`/api/claims/${claimId}`, 0);

  if (!claim) {
    return error ? (
      <p role="alert">
        Could not load {claimId}. {error}
      </p>
    ) : (
      <p>Loading {claimId}...</p>
    );
  }

  return (
    <>
      <header className="claim-header">
        <p>
          <a href="#/">Queue</a>
        </p>
        <h1>
          <span className="mono">{claim.claim_id}</span> {claim.summary}
        </h1>
        <p>
          <StatusBadge status={claim.status} /> {claim.customer_name},{" "}
          {label(claim.claim_type)}, submitted {date(claim.submitted_on)}
        </p>
      </header>
      <div className="claim-grid">
        <div className="column">
          <Decision claim={claim} />
          <TheClaim claim={claim} />
        </div>
        <div className="column">
          <ThePolicy policyId={claim.policy_id} />
          <TheHistory customerId={claim.customer_id} />
        </div>
      </div>
    </>
  );
}
