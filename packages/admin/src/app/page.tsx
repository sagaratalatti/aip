import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';

export default function Home() {
  return (
    <main className="p-8">
      <Card>
        <CardHeader><CardTitle>AIP Admin</CardTitle></CardHeader>
        <CardContent><Button>Scaffolded</Button></CardContent>
      </Card>
    </main>
  );
}
