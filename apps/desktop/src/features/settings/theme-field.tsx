import { Field, FieldLabel } from "@mino/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@mino/ui/components/native-select";
import { useTheme, type Theme } from "@mino/ui/components/theme-provider";

const THEMES: readonly { value: Theme; label: string }[] = [
  { value: "system", label: "Match the system" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function ThemeField() {
  const { theme, setTheme } = useTheme();

  const choose = (value: string) => {
    const chosen = THEMES.find((known) => known.value === value);
    if (chosen) {
      setTheme(chosen.value);
    }
  };

  return (
    <Field orientation="horizontal">
      <FieldLabel htmlFor="theme">Theme</FieldLabel>
      <NativeSelect id="theme" value={theme} onChange={(event) => choose(event.target.value)}>
        {THEMES.map(({ value, label }) => (
          <NativeSelectOption key={value} value={value}>
            {label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
