// Vectores independientes generados por lifecycle-identity-vectors.py.
use cardano/transaction.{OutputReference}
use grantflow/dual_lifecycle_identity.{AgreementRegistry, NeedRegistry, LifecycleManifest, checked_agreement_key, checked_obligation_key, checked_commitment_token, lifecycle_registry_token, lifecycle_manifest_hash, lifecycle_manifest_matches, valid_lifecycle_manifest, valid_lifecycle_seed}
use grantflow/dual_custody.{dual_agreement_token_name, dual_need_token_name}
use grantflow/identity.{project_token_name}
use grantflow/dual_receipt.{dual_orders_token, dual_receipt_token}

test vector_agreement_1() {
  expect Some(key) = checked_agreement_key(#"11111111111111111111111111111111111111111111111111111111", #"00")
  key == #"ff5d6959126a259039f22c963444f479a7ea5aebc3db8e585995ae81d55badf3" &&
    dual_agreement_token_name(key) == #"1cab112177ed78afc0a0bd7460b1d152bd8c33166ff9f91df0c9a4c8c1a3a60d" &&
    lifecycle_registry_token(AgreementRegistry, Some(key)) == Some(#"b0dea8337a327997f572f755cecba5a1adb594fb9d319beabe14c9f4ca66ec49")
}

test vector_agreement_64() {
  expect Some(key) = checked_agreement_key(#"11111111111111111111111111111111111111111111111111111111", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f")
  key == #"bf9168d3ae03ca82a4e3cdffc7e549c40120ad8a46dcbc88ac266a162772d70e" &&
    dual_agreement_token_name(key) == #"fda268b37b3d04e260b33db167ba989f2cfd9cd5df0cd5a704b37946ce484688" &&
    lifecycle_registry_token(AgreementRegistry, Some(key)) == Some(#"7bcdb649347ff0b191cd172897216364c50b58ec61ebed7c426ba3aebd34518c")
}

test vector_agreement_65() {
  expect Some(key) = checked_agreement_key(#"11111111111111111111111111111111111111111111111111111111", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f40")
  key == #"70a769537c211cb04a2beec6efaa17fc18960855eeb2f512bc172db35b784d53" &&
    dual_agreement_token_name(key) == #"86ef25661ed8e19b97cdb8e16d02042c9521f9bf626f05102e70834598fcbe79" &&
    lifecycle_registry_token(AgreementRegistry, Some(key)) == Some(#"adac2b75a7a2f55bd7acf8452810eac2cb9ca1708916944eb4ce0591570ff9e5")
}

test vector_agreement_128() {
  expect Some(key) = checked_agreement_key(#"11111111111111111111111111111111111111111111111111111111", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f707172737475767778797a7b7c7d7e7f")
  key == #"bca6ccafe7398006f4b8f2332d31ed176e146b17e7bc5e32fdcd1053d50819a2" &&
    dual_agreement_token_name(key) == #"188d81556a21619740315512baf99a480ea14ff0477abc77c14ac054a35c8d75" &&
    lifecycle_registry_token(AgreementRegistry, Some(key)) == Some(#"1822fad8c8d7969d2d327f74b9a953307b50083a86aca144fe625c19c9141a67")
}

test vector_boundary_ab_c() {
  expect Some(key) = checked_obligation_key(#"4142", #"43")
  key == #"2055e15d2dfc4de24ccc44995d6bea610787f45a8e5af3ccaf3ffd0942776393" &&
    dual_need_token_name(key) == #"de8731ba63fdd9b1212d8a61975d5629556da8c7c348daf220a97e1c89e530c1" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"61c17e518c41612b0246429a229314223747627ebc0a3a29d2d51a4cf52a3aa4")
}

test vector_boundary_a_bc() {
  expect Some(key) = checked_obligation_key(#"41", #"4243")
  key == #"e0d67c0a6f20875a600614bc1750a2d9d958a01f4b45b3b2603ef631c068dd64" &&
    dual_need_token_name(key) == #"e9f6b1df92781dd31f5a5a63b250bd3c9d0b1296efb9351f8dd58971de729be1" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"ca785c00d4df94d4d3a4396358f4e18720ee813d3eb04804d8586e8dda4a01ae")
}

test vector_need_1() {
  expect Some(key) = checked_obligation_key(#"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f", #"00")
  key == #"474ae5dd7f5a686fbc297b00ee9411b7d390e7690b97a1dbe8f3cb2d3c70e0ac" &&
    dual_need_token_name(key) == #"3a068022a6727895fd0567e8f30d6e2afa253e96d9ecbb1bb727c37469d5e34f" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"5c21cefc6062c9b55d40ec7074e65b58712107876d139857d3a6577e099c5b9e")
}

test vector_need_64() {
  expect Some(key) = checked_obligation_key(#"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f")
  key == #"7d2f5f2bab8a2490f0aa4494f0cb06f67e63c04841f91dc3bf20e8d84c66870e" &&
    dual_need_token_name(key) == #"a2d4d576b690f17f2513d84f709bb502db549d96ceb6ace33a9d392ef2c3862f" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"f17115d1a6e85b6c4291ce0ef3b209c9619ea846f0782d90996b1411d151acfc")
}

test vector_need_65() {
  expect Some(key) = checked_obligation_key(#"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f40")
  key == #"6e884051f20a7552eea5a955f258819148b4fbfc006df853968054dd31efc791" &&
    dual_need_token_name(key) == #"36430dedb8fec3287827476951088c363ead6a45685dea19673e5bf8c4e235a7" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"ce8a6b1adeffa22101185cfee91df7279f51224292669efe55d613944727b3f0")
}

test vector_need_128() {
  expect Some(key) = checked_obligation_key(#"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f", #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f202122232425262728292a2b2c2d2e2f303132333435363738393a3b3c3d3e3f404142434445464748494a4b4c4d4e4f505152535455565758595a5b5c5d5e5f606162636465666768696a6b6c6d6e6f707172737475767778797a7b7c7d7e7f")
  key == #"fd280dd0dfc4ceffc84379ac1b44f16b2bda3dc68983b9f8babec4570aa1045a" &&
    dual_need_token_name(key) == #"342a1a76974d439118e02b46723a495844de76fdb3035b4400cda003260f8461" &&
    lifecycle_registry_token(NeedRegistry, Some(key)) == Some(#"e1f3e853f460d3ab30da37ab88b96f0dfb3bc53d22abd615676e67dfda93407c")
}

test vector_commitment_0() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 0 }) == Some(#"3c01fe26b60a958495e7d31c5d2853229ea265c904f7d372331f24ca9081565c")
}

test vector_commitment_23() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 23 }) == Some(#"58ce159bae6dc89dba088cf16336184a886372f45e88dd8c974dd74b21d032bc")
}

test vector_commitment_24() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 24 }) == Some(#"e2866ef1daca9bbe28943d930b55d89a45af807c42d521a57a30f948ae910455")
}

test vector_commitment_255() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 255 }) == Some(#"d77706751dc9a64b308b208f7cf22270f14a3334501f3aa2a168424acdba43f5")
}

test vector_commitment_256() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 256 }) == Some(#"ed20bf4f2982a890df6de406e2589deebd44ae865e831f6141f0cb384d4f854a")
}

test vector_commitment_65535() {
  checked_commitment_token(OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 65535 }) == Some(#"2171878c9aa2b1276cf289629a664d0adf80ecc575ec9acca26ea451638b46ad")
}

fn manifest_none() -> LifecycleManifest {
  LifecycleManifest {
    version: 1,
    seed: OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 24 },
    agreement_hash: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    opener: #"01010101010101010101010101010101010101010101010101010101",
    agreement_issuer: #"02020202020202020202020202020202020202020202020202020202",
    need_issuer: #"03030303030303030303030303030303030303030303030303030303",
    agreement_reviser: #"04040404040404040404040404040404040404040404040404040404",
    authorization_authority: #"05050505050505050505050505050505050505050505050505050505",
    rate_authority: #"06060606060606060606060606060606060606060606060606060606",
    early_closer: None,
  }
}

test vector_manifest_none() {
  lifecycle_manifest_hash(manifest_none()) == Some(#"2e96965e795da61cfdc5c3a0d0c65d876519af7aa69283bccd64c48cc19e11a8")
}

fn manifest_some() -> LifecycleManifest {
  LifecycleManifest {
    version: 1,
    seed: OutputReference { transaction_id: #"000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f", output_index: 24 },
    agreement_hash: #"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    opener: #"01010101010101010101010101010101010101010101010101010101",
    agreement_issuer: #"02020202020202020202020202020202020202020202020202020202",
    need_issuer: #"03030303030303030303030303030303030303030303030303030303",
    agreement_reviser: #"04040404040404040404040404040404040404040404040404040404",
    authorization_authority: #"05050505050505050505050505050505050505050505050505050505",
    rate_authority: #"06060606060606060606060606060606060606060606060606060606",
    early_closer: Some(#"07070707070707070707070707070707070707070707070707070707"),
  }
}

test vector_manifest_some() {
  lifecycle_manifest_hash(manifest_some()) == Some(#"5053acbef6d51ae525c835ea59db8072d37685bb0e35ae026343b640c433cbbb")
}

test rejects_invalid_agreement() {
  checked_agreement_key("short", "REF") == None &&
    checked_agreement_key(manifest_none().opener, "") == None &&
    checked_agreement_key(manifest_none().opener, #"ababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababab") == None
}

test rejects_invalid_obligation() {
  checked_obligation_key("", "REF") == None &&
    checked_obligation_key("NS", "") == None &&
    checked_obligation_key(#"ababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababab", "REF") == None &&
    checked_obligation_key("NS", #"ababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababababab") == None
}

test rejects_invalid_seed() {
  let s = manifest_none().seed
  !valid_lifecycle_seed(OutputReference { ..s, output_index: -1 }) &&
    !valid_lifecycle_seed(OutputReference { ..s, output_index: 65536 }) &&
    !valid_lifecycle_seed(OutputReference { ..s, transaction_id: "bad" })
}

test rejects_invalid_registry_key() {
  lifecycle_registry_token(AgreementRegistry, Some("")) == None &&
    lifecycle_registry_token(NeedRegistry, Some("bad")) == None
}

test distinct_sentinels() {
  lifecycle_registry_token(AgreementRegistry, None) == Some("DUAL_AGREEMENTS") &&
    lifecycle_registry_token(NeedRegistry, None) == Some("DUAL_NEEDS") &&
    project_token_name != "DUAL_AGREEMENTS" && project_token_name != "DUAL_NEEDS" &&
    dual_orders_token != "DUAL_AGREEMENTS" && dual_orders_token != "DUAL_NEEDS"
}

test registry_domains_distinct() {
  let key = manifest_none().agreement_hash
  let a = lifecycle_registry_token(AgreementRegistry, Some(key))
  let n = lifecycle_registry_token(NeedRegistry, Some(key))
  a != n && a != Some(dual_agreement_token_name(key)) &&
    a != Some(dual_need_token_name(key)) && a != Some(dual_receipt_token(key)) &&
    n != Some(dual_agreement_token_name(key)) && n != Some(dual_need_token_name(key)) &&
    n != Some(dual_receipt_token(key))
}

test manifest_scope() {
  let m = manifest_none()
  expect Some(hash) = lifecycle_manifest_hash(m)
  let s = m.seed
  lifecycle_manifest_matches(m, m.seed, m.agreement_hash, hash) &&
    !lifecycle_manifest_matches(m, OutputReference { ..s, output_index: 25 }, m.agreement_hash, hash) &&
    !lifecycle_manifest_matches(m, m.seed, m.seed.transaction_id, hash) &&
    !lifecycle_manifest_matches(manifest_some(), m.seed, m.agreement_hash, hash)
}

test manifest_rejects_invalid_version_and_key() {
  let m = manifest_none()
  !valid_lifecycle_manifest(LifecycleManifest { ..m, version: 2 }) &&
    lifecycle_manifest_hash(LifecycleManifest { ..m, opener: "bad" }) == None &&
    lifecycle_manifest_hash(LifecycleManifest { ..m, agreement_hash: "bad" }) == None &&
    lifecycle_manifest_hash(LifecycleManifest { ..m, early_closer: Some("bad") }) == None
}

test manifest_binds_all_roles() {
  let m = manifest_none()
  let hash = lifecycle_manifest_hash(m)
  hash != lifecycle_manifest_hash(LifecycleManifest { ..m, opener: m.agreement_issuer }) &&
    hash != lifecycle_manifest_hash(LifecycleManifest { ..m, agreement_issuer: m.opener }) &&
    hash != lifecycle_manifest_hash(LifecycleManifest { ..m, need_issuer: m.opener }) &&
    hash != lifecycle_manifest_hash(LifecycleManifest { ..m, agreement_reviser: m.opener }) &&
    hash != lifecycle_manifest_hash(LifecycleManifest { ..m, authorization_authority: m.opener }) &&
    hash != lifecycle_manifest_hash(LifecycleManifest { ..m, rate_authority: m.opener }) &&
    hash != lifecycle_manifest_hash(manifest_some())
}

test manifest_allows_explicit_same_roles() {
  let m = manifest_none()
  valid_lifecycle_manifest(LifecycleManifest { ..m, agreement_issuer: m.opener, early_closer: Some(m.opener) })
}
