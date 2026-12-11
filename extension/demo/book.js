export const headers = [
  "",
  "Detalle",
  "Período",
  "Impuesto",
  "Concepto",
  "Subcpto",
  "Descripción",
  "Fecha Movimiento",
  "Debe",
  "Haber",
  "Saldo",
];
export const formatNative = (value) =>
  `${Math.floor(Math.abs(value) / 100).toLocaleString("en-US")}.${String(Math.abs(value) % 100).padStart(2, "0")}`;
export function movement(
  period,
  tax,
  subconcept,
  description,
  date,
  debit = 0,
  credit = 0,
  eligible = false,
) {
  return {
    cells: [
      "",
      "",
      period,
      tax,
      "019",
      subconcept,
      description,
      date,
      debit ? formatNative(debit) : "",
      credit ? formatNative(credit) : "",
      "",
    ],
    eligible,
  };
}
export function close(period, balance) {
  return {
    cells: [
      "",
      "",
      period,
      "",
      "",
      "",
      "Saldo",
      "12/07/2030",
      "",
      "",
      balance < 0 ? `(${formatNative(balance)})` : formatNative(balance),
    ],
    eligible: false,
  };
}
export function initialBook() {
  const rows = [];
  for (const [tax, value] of [
    ["020", 300000],
    ["021", 900000],
    ["024", 1100000],
  ])
    rows.push(
      movement(
        "07/2030",
        tax,
        "019",
        "Obligacion Mensual Monot.",
        "20/07/2030",
        value,
      ),
      close("07/2030", -value),
    );
  rows.push(
    movement(
      "03/2030",
      "021",
      "019",
      "Obligacion Mensual Monot.",
      "20/03/2030",
      900000,
    ),
    movement(
      "03/2030",
      "021",
      "019",
      "Crédito Reimput Obligacion Mensual Monot.",
      "05/03/2030",
      0,
      700000,
      true,
    ),
    movement(
      "03/2030",
      "021",
      "019",
      "Pago Obligacion Mensual Monot.",
      "20/03/2030",
      0,
      900000,
      true,
    ),
    close("03/2030", 700000),
  );
  rows.push(
    movement(
      "03/2030",
      "024",
      "019",
      "Obligacion Mensual Monot. (Obra Social)",
      "20/03/2030",
      1100000,
    ),
    movement(
      "03/2030",
      "024",
      "019",
      "Pago Obligacion Mensual Monot. (Obra Social)",
      "05/03/2030",
      0,
      1100000,
      true,
    ),
    movement(
      "03/2030",
      "024",
      "019",
      "Pago Obligacion Mensual Monot. (Obra Social)",
      "20/03/2030",
      0,
      1100000,
      true,
    ),
    movement(
      "03/2030",
      "024",
      "078",
      "Pago Ajustes Monot. (Obra Social)",
      "05/03/2030",
      0,
      500000,
      true,
    ),
    close("03/2030", 1600000),
  );
  return {
    identity: "demo-account",
    calculationDate: "12/07/2030",
    range: { from: "01/2030", to: "07/2030", tax: "Todos", type: "Todos" },
    rows: rows.map((r, index) => ({ ...r, index })),
  };
}
export function reconciliationBook() {
  const book = initialBook();
  book.calculationDate = "12/08/2030";
  book.range.to = "08/2030";
  book.rows.unshift(
    movement("08/2030", "020", "019", "Obligacion Mensual Monot.", "20/08/2030", 300000),
    movement("08/2030", "020", "019", "Pago Pendiente De Conciliacion", "10/08/2030", 0, 310000, true),
    close("08/2030", 10000),
  );
  book.rows.splice(4, 0,
    movement("07/2030", "020", "051", "Intereses Resarcitorios Monot.", "12/08/2030", 13500),
  );
  book.rows[5].cells[10] = "(3,135.00)";
  book.rows = book.rows.map((r, index) => ({ ...r, index }));
  return book;
}
