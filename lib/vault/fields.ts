export const documents = {
  generic: "General document",
  payslip: "Payslip",
  bank_statement: "Bank statement",
  passport: "Passport",
  id_card: "ID card",
} as const;
export type DocumentType = keyof typeof documents;
export interface Field {
  label: string;
  value: string;
  selected: boolean;
  source: "ocr" | "manual";
  edited: boolean;
}
export const emptyField = (): Field => ({
  label: "",
  value: "",
  selected: false,
  source: "manual",
  edited: true,
});
export const maxFields = 24;
const aliases: Record<string, string> = {
  employee: "employee_name",
  employer: "employer_name",
  gross_salary: "gross_pay",
  net_salary: "net_pay",
  deductions: "total_deductions",
  passport_number: "document_number",
  passport_no: "document_number",
  id_number: "document_number",
  dob: "date_of_birth",
  expiry_date: "date_of_expiry",
  account_no: "account_number",
};
function key(label: string) {
  const k = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (
    !/^[a-z][a-z0-9_]{0,63}$/.test(k) ||
    k in Object.prototype ||
    k === "prototype"
  )
    throw Error(
      "Use short, unique English field names starting with a letter.",
    );
  return Object.hasOwn(aliases, k) ? aliases[k] : k;
}
export function extractFields(text: string): Field[] {
  const rows: Field[] = [];
  for (const line of text.split(/\r?\n/)) {
    const pair = line
      .trim()
      .match(
        /^([a-zA-Z][\w .()'/-]{0,62}?)\s*(?::|=|\s{2,}|\s[-–]\s)\s*(.+?)\s*$/,
      );
    if (pair)
      rows.push({
        label: pair[1].trim(),
        value: pair[2].trim(),
        selected: false,
        source: "ocr",
        edited: false,
      });
    if (rows.length === maxFields) break;
  }
  return rows.length ? rows : [emptyField()];
}
export function selectedFields(rows: Field[]) {
  const fields: Record<
    string,
    {
      value: string;
      source: "ocr" | "manual";
      validated: false;
      validated_by: string[];
      user_edited: boolean;
    }
  > = Object.create(null);
  for (const row of rows) {
    if (!row.selected) continue;
    const label = key(row.label),
      value = row.value.trim();
    if (!value || new TextEncoder().encode(value).length > 512)
      throw Error("Each selected value must contain 1–512 bytes.");
    if (Object.hasOwn(fields, label))
      throw Error("Give selected fields different names.");
    fields[label] = {
      value,
      source: row.source,
      validated: false,
      validated_by: [],
      user_edited: row.edited,
    };
  }
  const count = Object.keys(fields).length;
  if (!count || count > maxFields)
    throw Error("Select the fields you want to seal.");
  return fields;
}
export function submission(
  rows: Field[],
  type: DocumentType,
  consent: boolean,
  sample: boolean,
) {
  if (!consent || sample || !Object.hasOwn(documents, type))
    throw Error("Review your document and give permission first.");
  return {
    schema: "pde.submission/v1" as const,
    request_id: "sp_" + crypto.randomUUID(),
    documents: [{ doc_type: type, fields: selectedFields(rows), checks: [] }],
    created_at: new Date().toISOString(),
  };
}
export type Submission = ReturnType<typeof submission>;
