// The three ways to request blood (UI/UX A, D; boards 03, 07, 09). The type is chosen
// once: on Seeker Home, in Guided Search, or on the first screen of a request started
// from a donor's card. From there it travels in the route, so no screen asks again.
export type StartMethod = "simple" | "streak" | "appointment";
export const START_METHODS: StartMethod[] = ["simple", "streak", "appointment"];

export const isStartMethod = (x: unknown): x is StartMethod => typeof x === "string" && (START_METHODS as string[]).includes(x);

/** How each type is named and explained wherever it is offered. */
export const METHOD_LOOK: Record<StartMethod, { icon: string; title: string; name: string; short: string; when: string; points: string[] }> = {
  simple: { icon: "water-outline", title: "lc2MethodSimple", name: "lc2SimpleRequest", short: "lc2HomeSimpleDesc", when: "gsSimpleWhen", points: ["gsSimple1", "gsSimple2"] },
  streak: { icon: "layers-outline", title: "lc2MethodStreak", name: "lc2StreakRequest", short: "lc2HomeStreakDesc", when: "gsStreakWhen", points: ["gsStreak1", "gsStreak2"] },
  appointment: { icon: "calendar-outline", title: "lc2MethodAppointment", name: "lc2AppointmentRequest", short: "lc2HomeAppointmentDesc", when: "gsAppointmentWhen", points: ["gsAppointment1", "gsAppointment2"] },
};
