import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Coming soon</CardTitle>
        <CardDescription>Event configuration, pricing and shortlisting arrive in Phases 2–5.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">You are signed in and have access to this area.</CardContent>
    </Card>
  );
}
