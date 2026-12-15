# Sale verification

A deal is not a sale when a proposal is sent, when a client says yes verbally, or when an invoice is issued.

The Owner records the customer's accepted-scope reference and deal value. The deal remains pending payment. Only the Owner can record a payment evidence reference and paid date; the API then sets the deal to Won and moves the business pipeline to Won.

The system stores evidence references, not card numbers, bank credentials or payment secrets. The owner is responsible for independently validating the payment proof. This is a recordkeeping control, not a payment processor or a guarantee that a receipt is genuine.