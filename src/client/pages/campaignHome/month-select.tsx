import { Calendar } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { Select } from "~/client/components/ui/select";

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function buildMonthOptions(count: number) {
  const today = new Date();

  return Array.from({ length: count }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth() - i, 1);
    const month = date.getMonth() + 1;
    const year = date.getFullYear();

    return {
      value: `${month}-${year}`,
      label: i === 0 ? "Mês atual" : `${MONTH_NAMES[date.getMonth()]} de ${year}`,
    };
  });
}

function MonthSelect() {
  const navigate = useNavigate();
  const location = useLocation();
  const searchParams = new URLSearchParams(location.search);

  const today = new Date();
  const month = Number(searchParams.get("month") ?? today.getMonth() + 1);
  const year = Number(searchParams.get("year") ?? today.getFullYear());
  const value = `${month}-${year}`;

  const options = buildMonthOptions(12);

  function handleSelect(next: string) {
    const [nextMonth, nextYear] = next.split("-");
    const sp = new URLSearchParams(location.search);
    sp.set("month", nextMonth!);
    sp.set("year", nextYear!);
    navigate(`?${sp.toString()}`, { preventScrollReset: true });
  }

  return (
    <Select.Root value={value} onValueChange={handleSelect}>
      <Select.Trigger className="w-auto gap-1 rounded-md px-3 py-1.5 text-xs">
        <Calendar size={13} className="shrink-0 text-muted-foreground" />
        <Select.Value />
      </Select.Trigger>
      <Select.Content position="popper" align="end">
        {options.map((option) => (
          <Select.Item key={option.value} value={option.value}>
            {option.label}
          </Select.Item>
        ))}
      </Select.Content>
    </Select.Root>
  );
}

export { MonthSelect };
