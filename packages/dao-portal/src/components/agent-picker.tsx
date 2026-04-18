'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Command, CommandInput, CommandList, CommandItem, CommandEmpty } from './ui/command';

type Agent = { did: string; name?: string; status: string };

export function AgentPicker({ value, onChange, filter }: { value?: string; onChange: (fp: string) => void; filter?: string }) {
  const [q, setQ] = useState('');
  const { data } = useQuery({
    queryKey: ['agents', q],
    queryFn: async () => {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/agents/list?q=${encodeURIComponent(q)}&pageSize=10`);
      return res.json() as Promise<{ rows: Agent[] }>;
    },
  });
  const rows = (data?.rows ?? []).filter((a) => !filter || a.status === filter);
  return (
    <Command>
      <CommandInput placeholder="Search agent by DID or name…" value={q} onValueChange={setQ} />
      <CommandList>
        {rows.length === 0 && <CommandEmpty>No matches</CommandEmpty>}
        {rows.map((a) => {
          const fp = a.did.replace('did:aip:', '');
          return (
            <CommandItem key={fp} value={fp} onSelect={() => onChange(fp)}>
              <span className="font-mono text-xs mr-2">{fp.slice(0, 12)}…</span>
              <span>{a.name ?? '—'}</span>
              {value === fp && <span className="ml-auto">✓</span>}
            </CommandItem>
          );
        })}
      </CommandList>
    </Command>
  );
}
