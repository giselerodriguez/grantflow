use grantflow/policy.{category_eligible}
use grantflow/settlement_state.{valid_commitment, valid_commitment_debit, valid_need, valid_need_credit}
use grantflow/tests/fixtures.{test_agreement, test_deposit, test_opener, test_policy}
use grantflow/types.{CommitmentState, NeedState}

const other_policy = #"44444444444444444444444444444444444444444444444444444444"
const other_key = #"55555555555555555555555555555555555555555555555555555555"
const other_hash = #"6666666666666666666666666666666666666666666666666666666666666666"

fn commitment() -> CommitmentState {
  CommitmentState {
    project_policy: test_policy,
    commitment_id: test_agreement,
    funder: test_opener,
    commitment_agreement_hash: test_agreement,
    category: "EQUIPMENT",
    contributed: 100_000_000,
    disbursed: 20_000_000,
    refunded: 0,
    balance: 80_000_000,
    technical_deposit: test_deposit,
  }
}

fn need() -> NeedState {
  NeedState {
    project_policy: test_policy,
    obligation_key: other_hash,
    category: "EQUIPMENT",
    approved_amount: 90_000_000,
    paid: 20_000_000,
    recipient: other_key,
    evidence_hash: test_agreement,
    technical_deposit: test_deposit,
  }
}

fn debit(c: CommitmentState, amount: Int) -> CommitmentState {
  CommitmentState { ..c, disbursed: c.disbursed + amount, balance: c.balance - amount }
}

fn credit(n: NeedState, amount: Int) -> NeedState {
  NeedState { ..n, paid: n.paid + amount }
}

test accepts_valid_commitment() {
  valid_commitment(commitment())
}

test accepts_valid_need() {
  valid_need(need())
}

test accepts_partial_debit() {
  let c = commitment()
  valid_commitment_debit(c, debit(c, 30_000_000), 30_000_000)
}

test accepts_full_remaining_debit() {
  let c = commitment()
  valid_commitment_debit(c, debit(c, c.balance), c.balance)
}

test accepts_partial_credit() {
  let n = need()
  valid_need_credit(n, credit(n, 30_000_000), 30_000_000)
}

test accepts_full_remaining_credit() {
  let n = need()
  valid_need_credit(n, credit(n, 70_000_000), 70_000_000)
}

test accepts_successive_debits() {
  let c = commitment()
  let next = debit(c, 30_000_000)
  and {
    valid_commitment_debit(c, next, 30_000_000),
    valid_commitment_debit(next, debit(next, 50_000_000), 50_000_000),
  }
}

test accepts_successive_credits() {
  let n = need()
  let next = credit(n, 30_000_000)
  and {
    valid_need_credit(n, next, 30_000_000),
    valid_need_credit(next, credit(next, 40_000_000), 40_000_000),
  }
}

test rejects_zero_debit() {
  let c = commitment()
  valid_commitment_debit(c, c, 0) == False
}

test rejects_negative_debit() {
  let c = commitment()
  valid_commitment_debit(c, debit(c, -1), -1) == False
}

test rejects_excess_debit() {
  let c = commitment()
  valid_commitment_debit(c, debit(c, c.balance + 1), c.balance + 1) == False
}

test rejects_zero_credit() {
  let n = need()
  valid_need_credit(n, n, 0) == False
}

test rejects_negative_credit() {
  let n = need()
  valid_need_credit(n, credit(n, -1), -1) == False
}

test rejects_excess_credit() {
  let n = need()
  valid_need_credit(n, credit(n, 70_000_001), 70_000_001) == False
}

test rejects_invalid_conservation() {
  let c = commitment()
  valid_commitment(CommitmentState { ..c, balance: c.balance + 1 }) == False
}

test rejects_negative_balance_even_if_conserved() {
  let c = commitment()
  valid_commitment(CommitmentState { ..c, balance: -1, disbursed: c.contributed + 1 }) == False
}

test rejects_negative_disbursement_even_if_conserved() {
  let c = commitment()
  valid_commitment(CommitmentState { ..c, disbursed: -1, balance: c.contributed + 1 }) == False
}

test rejects_negative_refund_even_if_conserved() {
  let c = commitment()
  valid_commitment(CommitmentState { ..c, refunded: -1, balance: c.balance + 1 }) == False
}

test rejects_debit_after_refund() {
  let original = commitment()
  let c = CommitmentState { ..original, refunded: 1, balance: original.balance - 1 }
  valid_commitment_debit(c, debit(c, 1), 1) == False
}

test rejects_overpaid_initial_need() {
  let n = need()
  valid_need(NeedState { ..n, paid: n.approved_amount + 1 }) == False
}

test rejects_negative_initial_paid() {
  let n = need()
  valid_need(NeedState { ..n, paid: -1 }) == False
}

test rejects_changed_funder() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, funder: other_key }, 1) == False
}

test rejects_changed_commitment_id() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, commitment_id: other_hash }, 1) == False
}

test rejects_changed_commitment_deposit() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, technical_deposit: next.technical_deposit - 1 }, 1) == False
}

test rejects_wrong_debit_accounting() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, disbursed: c.disbursed }, 1) == False
}

test rejects_changed_commitment_agreement() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, commitment_agreement_hash: other_hash }, 1) == False
}

test rejects_changed_need_recipient() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, recipient: test_opener }, 1) == False
}

test rejects_changed_need_limit() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, approved_amount: n.approved_amount + 1 }, 1) == False
}

test rejects_changed_need_identity() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, obligation_key: test_agreement }, 1) == False
}

test rejects_changed_need_deposit() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, technical_deposit: next.technical_deposit + 1 }, 1) == False
}

test rejects_changed_need_evidence() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, evidence_hash: other_hash }, 1) == False
}

test accepts_matching_category() {
  category_eligible(commitment(), need())
}

test rejects_different_category() {
  let n = need()
  category_eligible(commitment(), NeedState { ..n, category: "SOFTWARE" }) == False
}

test rejects_cross_project() {
  let n = need()
  category_eligible(commitment(), NeedState { ..n, project_policy: other_policy }) == False
}

test rejects_changed_commitment_category() {
  let c = commitment()
  let next = debit(c, 1)
  valid_commitment_debit(c, CommitmentState { ..next, category: "SOFTWARE" }, 1) == False
}

test rejects_changed_need_category() {
  let n = need()
  let next = credit(n, 1)
  valid_need_credit(n, NeedState { ..next, category: "SOFTWARE" }, 1) == False
}
