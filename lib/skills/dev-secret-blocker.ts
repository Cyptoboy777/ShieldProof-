import type { Skill } from "./types";
export const dev: Skill = {
  id: "dev-secret-blocker",
  name: "Dev Secret Blocker",
  short: "Secrets",
  description: "Keys & credentials",
  sample: `# Synthetic development fixture
API_KEY=sk-test-EXAMPLE0000000000
DATABASE_URL=postgres://demo:example@localhost/example
JWT_TOKEN=eyJhbGciOiJIUzI1NiJ9.eyJkZW1vIjp0cnVlfQ.example
SEED_PHRASE="fictional recovery words for demonstration only"`,
  check(_, c) {
    return [
      ...(c.API_KEY || c.SECRET
        ? [
            "Move credentials into a secrets manager. Rotate any keys already shared and check repository history.",
          ]
        : []),
      ...(c.JWT ? ["Revoke exposed sessions and use short-lived tokens."] : []),
      ...(c.SEED
        ? [
            "Keep recovery words offline. If disclosed, follow your wallet provider’s recovery process.",
          ]
        : []),
      "Use placeholders in .env.example and enable pre-commit secret scanning.",
    ];
  },
};
