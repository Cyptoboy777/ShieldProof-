// Stateless scoring inside T3. The component imports no data access capabilities.
use std::collections::BTreeMap;

fn score(bytes: &[u8]) -> Result<Vec<u8>, String> {
    #[derive(serde::Deserialize)]
    #[serde(deny_unknown_fields)]
    struct Input {
        counts: BTreeMap<String, u16>,
    }
    let input: Input = serde_json::from_slice(bytes).map_err(|_| "invalid counts")?;
    let mut total: u32 = 0;
    let mut penalty: u32 = 0;
    for (key, n) in input.counts {
        let weight = match key.as_str() {
            "API_KEY" | "JWT" | "SEED" | "SECRET" => 25,
            "EMAIL" | "PHONE" | "NAME" | "ADDRESS" => 5,
            "PAN" | "AADHAAR" | "SSN" | "BANK" | "CARD" | "SALARY" | "LEGAL" => 10,
            _ => return Err("unsupported category".into()),
        };
        total += u32::from(n);
        if n == 0 || total > 2000 {
            return Err("out of range".into());
        }
        penalty += u32::from(n) * weight;
    }
    let score = 100u32.saturating_sub(penalty);
    Ok(format!(r#"{{"score":{score},"total":{total}}}"#).into_bytes())
}

#[cfg(target_arch = "wasm32")]
mod component {
    wit_bindgen::generate!({ world: "shieldproof", path: "wit", generate_all });
    use exports::z::shieldproof::contracts::{GenericInput, Guest};
    struct Component;
    fn run(req: GenericInput) -> Result<Vec<u8>, String> {
        super::score(req.input.as_deref().ok_or("input required")?)
    }
    impl Guest for Component {
        fn resume(req: GenericInput) -> Result<Vec<u8>, String> { run(req) }
        fn contract(req: GenericInput) -> Result<Vec<u8>, String> { run(req) }
        fn secrets(req: GenericInput) -> Result<Vec<u8>, String> { run(req) }
        fn validate(req: GenericInput) -> Result<Vec<u8>, String> { run(req) }
    }
    export!(Component);
}

#[test]
fn checks_score_and_bounds() {
    assert_eq!(score(br#"{"counts":{"NAME":1,"EMAIL":1,"PHONE":1,"SALARY":1}}"#).unwrap(), br#"{"score":75,"total":4}"#);
    assert_eq!(score(br#"{"counts":{"SEED":4}}"#).unwrap(),br#"{"score":0,"total":4}"#);
    assert!(score(br#"{"counts":{"NAME":2001}}"#).is_err());
    assert!(score(br#"{"counts":{},"document":"x"}"#).is_err());
}
