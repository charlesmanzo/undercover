import { type ClaimSummary, REFRESH_MS, useJson } from "./api";
import { DecisionBadge, StatusBadge } from "./Badge";
import { STATUS_LABELS, STATUSES, date, label, money } from "./format";

export function Queue() {
  const { data: claims, error } = useJson<ClaimSummary[]>(
    "/api/claims",
    REFRESH_MS,
  );

  if (!claims) {
    return error ? (
      <p role="alert">Could not load the queue. {error}</p>
    ) : (
      <p>Loading the queue...</p>
    );
  }

  return (
    <>
      <section className="counts" aria-label="Claims by status">
        {STATUSES.map((status) => (
          <div key={status} className="panel count">
            <span className="count-number">
              {claims.filter((claim) => claim.status === status).length}
            </span>
            <span className={`badge status-${status}`}>
              {STATUS_LABELS[status]}
            </span>
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>Queue</h2>
        <table className="queue">
          <thead>
            <tr>
              <th scope="col">Claim</th>
              <th scope="col">Customer</th>
              <th scope="col">Type</th>
              <th scope="col">Summary</th>
              <th scope="col">Submitted</th>
              <th scope="col" className="number">
                Claimed
              </th>
              <th scope="col">Status</th>
              <th scope="col">Decision</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => (
              <tr key={claim.claim_id}>
                <td className="nowrap">
                  <a className="mono" href={`#/claims/${claim.claim_id}`}>
                    {claim.claim_id}
                  </a>
                </td>
                <td>{claim.customer_name}</td>
                <td className="nowrap">{label(claim.claim_type)}</td>
                <td>{claim.summary}</td>
                <td className="nowrap">{date(claim.submitted_on)}</td>
                <td className="number mono">{money(claim.amount_claimed)}</td>
                <td>
                  <StatusBadge status={claim.status} />
                </td>
                <td className="nowrap">
                  {claim.decision && (
                    <>
                      <DecisionBadge decision={claim.decision} />{" "}
                      {claim.decision === "approve" &&
                        claim.payout !== null && (
                          <span className="mono">{money(claim.payout)}</span>
                        )}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
