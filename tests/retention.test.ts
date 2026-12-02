import { describe, expect, test } from "bun:test";
import { nextTrashPurgeAt, TRASH_RETENTION_MS } from "../src/prompts/retention";

describe("previsão do expurgo da lixeira", () => {
  test("usa a rotina das 03:00 UTC quando o prazo vence antes dela", () => {
    const eligibleAt = Date.UTC(2026, 11, 1, 2);

    expect(nextTrashPurgeAt(eligibleAt - TRASH_RETENTION_MS, eligibleAt - 60 * 60 * 1_000))
      .toBe(Date.UTC(2026, 11, 1, 3));
  });

  test("usa o dia seguinte quando o prazo vence depois da rotina diária", () => {
    const eligibleAt = Date.UTC(2026, 11, 1, 4);

    expect(nextTrashPurgeAt(eligibleAt - TRASH_RETENTION_MS, eligibleAt - 60 * 60 * 1_000))
      .toBe(Date.UTC(2026, 11, 2, 3));
  });

  test("mostra a próxima execução para itens que já passaram do prazo", () => {
    const alreadyEligible = Date.UTC(2026, 11, 1, 1);
    const deletedAt = alreadyEligible - TRASH_RETENTION_MS;

    expect(nextTrashPurgeAt(deletedAt, Date.UTC(2026, 11, 1, 2)))
      .toBe(Date.UTC(2026, 11, 1, 3));
    expect(nextTrashPurgeAt(deletedAt, Date.UTC(2026, 11, 1, 4)))
      .toBe(Date.UTC(2026, 11, 2, 3));
  });
});
