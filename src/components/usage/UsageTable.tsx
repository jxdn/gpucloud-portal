import { Link } from "react-router";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCount, type UsageGroup } from "@/lib/usage";
import { cn } from "@/lib/utils";

/** UsageTable lists usage per endpoint, model, token or user, most tokens first. */
export function UsageTable({ groups, nameHeader }: { groups: UsageGroup[]; nameHeader: string }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>{nameHeader}</TableHead>
          <TableHead className="text-right">Requests</TableHead>
          <TableHead className="text-right">Errors</TableHead>
          <TableHead className="text-right">Input tokens</TableHead>
          <TableHead className="text-right">Output tokens</TableHead>
          <TableHead className="text-right">Total tokens</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {groups.map((g) => (
          <TableRow key={g.key}>
            <TableCell className="max-w-72">
              <div className="truncate">
                {g.href ? (
                  <Link to={g.href} className="text-primary hover:underline">
                    {g.label}
                  </Link>
                ) : (
                  <span className={g.deleted ? "font-mono text-xs text-muted-foreground" : undefined}>{g.label}</span>
                )}
                {g.deleted && <span className="ml-2 text-xs text-muted-foreground">(deleted)</span>}
              </div>
              {g.detail && <div className="truncate text-xs text-muted-foreground">{g.detail}</div>}
            </TableCell>
            <Num value={g.requests} />
            <Num value={g.errors} muted={g.errors === 0} />
            <Num value={g.promptTokens} />
            <Num value={g.completionTokens} />
            <Num value={g.totalTokens} strong />
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function Num({ value, muted, strong }: { value: number; muted?: boolean; strong?: boolean }) {
  return (
    <TableCell className={cn("text-right tabular-nums", muted && "text-muted-foreground", strong && "font-medium")}>
      {formatCount(value)}
    </TableCell>
  );
}
