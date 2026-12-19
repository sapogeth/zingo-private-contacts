import { LANGUAGES, makeI18n } from "./i18n";
import en from "./translations/en.json";
import es from "./translations/es.json";
import pt from "./translations/pt.json";
import ru from "./translations/ru.json";
import tr from "./translations/tr.json";

const dictionaries = { en, es, pt, ru, tr };
const placeholders = (value: string) => [...value.matchAll(/\{([a-zA-Z]+)\}/g)].map((match) => match[1]).sort();

it.each(LANGUAGES)("provides complete and interpolatable private contact translations in %s", (language) => {
  const i18n = makeI18n();
  const translated: Record<string, string> = dictionaries[language].privateContacts;
  expect(Object.keys(translated).sort()).toEqual(Object.keys(en.privateContacts).sort());
  for (const [key, source] of Object.entries(en.privateContacts)) {
    const args = Object.fromEntries(placeholders(source).map((name) => [name, "ARGUMENT"]));
    expect(placeholders(translated[key])).toEqual(placeholders(source));
    const rendered = i18n.t(`privateContacts.${key}`, { locale: language, ...args });
    expect(rendered).not.toMatch(/missing.*translation/i);
    expect(rendered.includes("ARGUMENT")).toBe(Object.keys(args).length > 0);
  }
});

it("falls back to the English contact translation for an unsupported locale", () => {
  expect(makeI18n().t("privateContacts.signature-verified", { locale: "xx" })).toBe(
    en.privateContacts["signature-verified"],
  );
});
