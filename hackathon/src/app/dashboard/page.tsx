import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Coming soon</CardTitle>
        <CardDescription>Team setup, the billing cart and your event pass arrive in Phase 3.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">You are signed in and have access to this area.</CardContent>
    </Card>
  );
}
