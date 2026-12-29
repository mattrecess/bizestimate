import SlowNotice from "@/components/SlowNotice";

// Every page: a quiet "Loading…" at first, and after 5 seconds a "right back" note with a joke.
export default function Loading() {
  return <SlowNotice />;
}
