import { describe, expect, it } from "vitest";
import { adjustOccupiedBeds, filterProperties, formatINR, type Property } from "@/lib/stays-data";

const SAMPLE_TEST_PROPERTIES: Property[] = [
  {
    id: "1",
    slug: "palm-residency",
    name: "The Palm Residency",
    city: "Bengaluru",
    locality: "Indiranagar",
    accommodation: "Co-Living",
    rating: 4.8,
    reviews: 12,
    monthlyRent: 12500,
    rooms: 10,
    floors: 3,
    beds: 30,
    availableBeds: 5,
    lift: true,
    image: "/images/sri-sadan-building.png",
    description: "Test property",
    facilities: ["Free Wi-Fi"],
    supportsMonthlyStay: true,
    supportsShortStay: true,
  },
  {
    id: "2",
    slug: "maple-house",
    name: "Maple House Living",
    city: "Bengaluru",
    locality: "Koramangala",
    accommodation: "Boys",
    rating: 4.7,
    reviews: 8,
    monthlyRent: 9800,
    rooms: 8,
    floors: 2,
    beds: 24,
    availableBeds: 4,
    lift: true,
    image: "/images/sri-sadan-room.png",
    description: "Test boys property",
    facilities: ["Free Wi-Fi"],
    supportsMonthlyStay: true,
    supportsShortStay: false,
  },
];

describe("hostel discovery and occupancy rules", () => {
  it("filters stays by city and accommodation type together", () => {
    const results = filterProperties(SAMPLE_TEST_PROPERTIES, "Bengaluru", "Boys");
    expect(results.map((property) => property.id)).toEqual(["2"]);
  });

  it("filters stays by stay duration", () => {
    expect(
      filterProperties(SAMPLE_TEST_PROPERTIES, "Bengaluru", "Any", "Monthly Stay").map((p) => p.id),
    ).toEqual(["1", "2"]);
    expect(
      filterProperties(SAMPLE_TEST_PROPERTIES, "Bengaluru", "Any", "Short Stay").map((p) => p.id),
    ).toEqual(["1"]);
  });

  it("shows Indian currency for monthly rents", () => {
    expect(formatINR(12500)).toBe("₹12,500");
  });

  it("keeps filled beds between zero and a room's sharing capacity", () => {
    expect(adjustOccupiedBeds(3, 4, 1)).toBe(4);
    expect(adjustOccupiedBeds(4, 4, 1)).toBe(4);
    expect(adjustOccupiedBeds(0, 4, -1)).toBe(0);
  });
});
