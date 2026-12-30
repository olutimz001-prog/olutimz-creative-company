import { ConfirmButton, StateForm } from "@/components/forms";
import { Band } from "@/components/topbar";
import { answerPayment, recordPayment, removeAccount, setBankDetails, setContactEmail, setExchangeRate, setPlan, setStorageLimit, setUserStatus } from "@/lib/actions";
import { requireAdmin } from "@/lib/auth";
import { stuckRefunds } from "@/lib/cards";
import { keptUntil } from "@/lib/cleanup";
import { backupStatus } from "@/lib/backup";
import { formatBytes, formatDay, formatMoment, GB } from "@/lib/config";
import { contactEmail } from "@/lib/contact";
import { bothPrices, dollars, exchangeRate } from "@/lib/currency";
import { all, type User } from "@/lib/db";
import { emailReady } from "@/lib/email";
import { bankDetails, type Payment } from "@/lib/payments";
import { getPlan, isOverdue, isPaidPlan, PLANS } from "@/lib/plans";

export const metadata = { title: "Admin" };

type Row = User & { galleries: number; used: number; last4: string | null; failures: number | null };

export default async function Admin() {
  const admin = await requireAdmin();
  const users = all<Row>(
    `SELECT u.*, c.last4, c.failures,
       (SELECT COUNT(*) FROM galleries WHERE user_id = u.id) AS galleries,
       (SELECT COALESCE(SUM(m.size), 0) FROM media m JOIN galleries g ON g.id = m.gallery_id WHERE g.user_id = u.id) AS used
     FROM users u LEFT JOIN cards c ON c.user_id = u.id WHERE u.role = 'photographer' ORDER BY u.requested_plan IS NULL, COALESCE(u.plan_until, 9e15) > ?, u.created_at DESC`,
    Date.now(),
  );
  const waiting = all<Payment & { name: string; email: string }>("SELECT p.*, u.name, u.email FROM payments p JOIN users u ON u.id = p.user_id WHERE p.status = 'waiting' ORDER BY p.created_at");
  const isWaiting = new Set(waiting.map((p) => p.user_id));
  const stuck = stuckRefunds();
  const bank = bankDetails();
  const backup = await backupStatus();
  const total = (key: "galleries" | "used") => users.reduce((n, u) => n + u[key], 0);
  return (
    <>
      <Band user={admin}>
        <h1>Your <em>photographers</em></h1>
        <dl className="stats">
          <div><dt>Accounts</dt><dd>{users.length}</dd></div>
          <div><dt>Galleries</dt><dd>{total("galleries")}</dd></div>
          <div><dt>Storage used</dt><dd>{formatBytes(total("used"))}</dd></div>
        </dl>
      </Band>
      <main className="wrap page">
        {waiting.length > 0 && (
          <section className="panel stack stopped" aria-label="Payments to check">
            <h2>{waiting.length === 1 ? "1 payment to check" : `${waiting.length} payments to check`}</h2>
            <p>Look for the money in your bank account before you confirm. A picture alone doesn&apos;t prove it arrived.</p>
            <ul className="proofs">
              {waiting.map((p) => (
                <li key={p.id}>
                  <a href={`/api/payments/${p.id}`} target="_blank"><img src={`/api/payments/${p.id}`} alt={`Payment picture from ${p.name}`} /></a>
                  <div>
                    <p><strong>{p.name}</strong> <span className="small muted">{p.email}</span></p>
                    <p>{p.amount} for {getPlan(p.plan).name}, sent on {formatDay(p.created_at)}</p>
                    <div className="row">
                      <form action={answerPayment.bind(null, p.id, true)}><button className="button primary">Money received</button></form>
                      <ConfirmButton action={answerPayment.bind(null, p.id, false)} message={`Tell ${p.name} you couldn't find this payment?`} className="link-button danger">Not received</ConfirmButton>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
        {users.length === 0 ? (
          <div className="empty"><h2>No photographers yet</h2><p className="muted">They appear here after they create an account.</p></div>
        ) : (
          <div className="table-scroll panel">
            <table>
              <thead><tr><th>Photographer</th><th>Galleries</th><th>Plan</th><th>Used</th><th>Limit (GB)</th><th>Status</th><th /></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong><br /><span className="small muted">{u.email}</span></td>
                    <td>{u.galleries}</td>
                    <td>
                      <StateForm action={setPlan.bind(null, u.id)} submit="Save" className="row">
                        <select key={`${u.plan}-${u.requested_plan}`} className="inline-input wide" name="plan" defaultValue={u.requested_plan ?? u.plan} aria-label={`Plan for ${u.name}`}>
                          {PLANS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                      </StateForm>
                      {u.requested_plan && <span className="small">On {getPlan(u.plan).name}. Asked for <strong>{getPlan(u.requested_plan).name}</strong>, {bothPrices(getPlan(u.requested_plan).price)}: save once they&apos;ve paid.</span>}
                      {isPaidPlan(u.plan) && (
                        <div className="small">
                          {!u.plan_until ? "No end date." : isOverdue(u) ? <span className="error">Not paid since {formatDay(u.plan_until)}. Uploads are stopped.</span> : `${u.free_month === 1 ? "Free month until" : "Paid until"} ${formatDay(u.plan_until)}.`}
                          {u.last4 !== null && <> {u.failures ? <span className="error">Card ending in {u.last4} failed {u.failures === 1 ? "once" : `${u.failures} times`}.</span> : `Pays by card ending in ${u.last4}.`} </>}
                          {!isWaiting.has(u.id) && <ConfirmButton action={recordPayment.bind(null, u.id)} message={`Has ${u.name} paid ${bothPrices(getPlan(u.plan).price)}? This adds one month.`} className="link-button">Mark as paid</ConfirmButton>}
                        </div>
                      )}
                    </td>
                    <td>{formatBytes(u.used)}{u.over_since && keptUntil(u) && <><br /><span className="small error">Too much for what they pay. Oldest files go on {formatDay(keptUntil(u)!)}.</span></>}</td>
                    <td>
                      <StateForm action={setStorageLimit.bind(null, u.id)} submit="Save" className="row">
                        <input key={u.storage_limit} className="inline-input" name="gb" type="number" min="0" step="any" defaultValue={u.storage_limit / GB} aria-label={`Storage limit in GB for ${u.name}`} />
                      </StateForm>
                    </td>
                    <td>{u.status === "active" ? "Active" : <span className="error">Suspended</span>}</td>
                    <td>
                      {u.status === "active" ? (
                        <ConfirmButton action={setUserStatus.bind(null, u.id, "suspended")} message={`Suspend ${u.name}? They'll be logged out and their galleries will go offline.`} className="link-button danger">Suspend</ConfirmButton>
                      ) : (
                        <form action={setUserStatus.bind(null, u.id, "active")}><button className="link-button">Reactivate</button></form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {stuck > 0 && <p className="panel stopped">{stuck === 1 ? "1 refund hasn't" : `${stuck} refunds haven't`} gone through for two days. Check that there is money in your Paystack balance.</p>}
        {!emailReady() && (
          <p className="panel">Emails are off: nobody gets payment alerts, email checks or password resets yet. To turn them on, double-click <strong>Connect email</strong> in the site&apos;s folder.</p>
        )}
        <section className="panel stack rate" id="bank">
          <h2>How photographers pay you</h2>
          <p>{bank.account_number ? "Photographers see this on their payment page." : "Add your bank details so photographers can pay you."}</p>
          <StateForm action={setBankDetails} submit="Save details">
            <label className="field">Bank<input name="bank_name" maxLength={80} required defaultValue={bank.bank_name} /></label>
            <label className="field">Account name<input name="account_name" maxLength={120} required defaultValue={bank.account_name} /></label>
            <label className="field">Account number<input name="account_number" inputMode="numeric" maxLength={14} required defaultValue={bank.account_number} /></label>
            <label className="field">How to pay in dollars (optional)<textarea name="dollar_details" rows={4} maxLength={1000} defaultValue={bank.dollar_details} /></label>
          </StateForm>
        </section>
        <section className="panel stack rate">
          <h2>Dollar prices</h2>
          <p>People outside Nigeria see dollars, worked out from your naira prices. Update this when the exchange rate moves.</p>
          <StateForm action={setExchangeRate} submit="Update" className="row">
            <label className="field">Naira to one dollar<input key={exchangeRate()} name="rate" type="number" min="100" max="100000" step="any" required defaultValue={exchangeRate()} /></label>
          </StateForm>
          <p>{PLANS.filter((p) => p.price > 0).map((p) => `${p.name} ${dollars(p.price)}`).join(", ")}</p>
        </section>
        <section className="panel stack rate" id="contact">
          <h2>Contact email</h2>
          <p>Shown at the bottom of the site and on the Privacy and Terms pages, so anyone can write to you.</p>
          <StateForm action={setContactEmail} submit="Save email">
            <label className="field">Email address<input name="contact" type="email" maxLength={200} defaultValue={contactEmail()} /></label>
          </StateForm>
        </section>
        <section className="panel stack rate" id="delete">
          <h2>Delete an account</h2>
          <p>Use this when a photographer asks you to delete their account. It deletes their galleries, photos, videos and payment records for good, and their clients&apos; links stop working. To pause someone instead, use Suspend.</p>
          <StateForm action={removeAccount} submit="Delete for good">
            <label className="field">Their email address<input name="delete_email" type="email" autoComplete="off" required maxLength={200} /></label>
            <label className="check"><input type="checkbox" name="sure" required /> I understand this can&apos;t be undone</label>
          </StateForm>
        </section>
        <section className={`panel stack rate${backup.late ? " stopped" : ""}`} id="backups">
          <h2>Backups</h2>
          <p>{backup.at ? `Last backup: ${formatMoment(backup.at)}.` : "No backup yet."}{backup.late && <> <span className="error">Backups have stopped. Ask whoever looks after the site to check.</span></>}</p>
          <p>Accounts, galleries, plans and payment pictures are copied every day while the site is running, and kept for about two weeks. Photos and videos are not in this copy.</p>
          <p>{!backup.toCloud ? "These copies are only on the site\u2019s own computer." : backup.cloudAt ? `Also in cloud storage: ${formatMoment(backup.cloudAt)}.` : "The cloud copy hasn\u2019t been made yet."}</p>
        </section>
      </main>
    </>
  );
}
