# Sale verification

A deal is not a sale when a proposal is created, internally approved, sent, verbally accepted, or invoiced.

## Record written customer acceptance

Only the Owner can record an accepted project. The customer must have explicitly accepted the exact written scope and terms. The deal must link to an owner-approved, unexpired proposal for the same business. The owner enters a safe reference to the customer's signed scope, accepted proposal or written confirmation and explicitly attests that it matches the approved proposal's scope, price, delivery window, payment terms and tax treatment.

The deal value and currency are taken directly from the approved proposal. The client cannot override them when creating the deal. A proposal can have only one pending/paid deal; duplicate acceptance attempts are rejected. A successfully recorded acceptance creates a deal in `pending_payment`; it does not count as revenue.

## Verify cleared payment

Only the Owner can verify payment. The Owner must inspect the actual business bank/payment account, match the cleared funds to the deal, record a safe evidence reference and paid date, and explicitly attest that the funds are cleared. The API requires this boolean attestation and the evidence reference/date before the deal can become Won.

The deal update, business pipeline change, lead event and audit record are committed in one conditional D1 batch. A concurrent retry cannot create duplicate payment audit events or verify an already completed deal twice.

## Evidence limits and responsibility

The system stores evidence references and owner attestations, not card numbers, bank credentials or payment secrets. An attestation is an accountability statement; it does not independently authenticate a signed document, bank transaction, receipt or customer identity. The owner remains responsible for independently validating the underlying evidence before checking either box.

This is a recordkeeping control, not a payment processor, bank verification integration, legal signature service or guarantee that a receipt is genuine. Do not count the deal as Won until the verification endpoint succeeds.
