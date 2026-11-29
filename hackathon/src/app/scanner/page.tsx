import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Coming soon</CardTitle>
        <CardDescription>QR gate check-in and meal redemption arrive in Phase 4.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">You are signed in and have access to this area.</CardContent>
    </Card>
  );
}
