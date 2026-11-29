import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function Page() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Coming soon</CardTitle>
        <CardDescription>Blind artifact viewer and rubric scorepads arrive in Phase 5.</CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-muted-foreground">You are signed in and have access to this area.</CardContent>
    </Card>
  );
}
