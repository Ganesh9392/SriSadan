import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchMe, logoutAccount } from "@/lib/api/auth";
import { refreshSession, registerUnauthorizedHandler, setAccessToken } from "@/lib/api/client";
import { addFavorite, listFavorites, removeFavorite } from "@/lib/api/hostels";
import type { AccommodationType, StayDuration, UserDto } from "@/lib/api/types";

type AuthContextValue = {
  user: UserDto | null;
  authReady: boolean;
  isAuthenticated: boolean;
  favoriteIds: string[];
  searchCity: string;
  searchArea: string;
  searchType: AccommodationType | "Any";
  searchDuration: StayDuration;
  minMonthlyRent: number | null;
  maxMonthlyRent: number | null;
  minDailyRent: number | null;
  maxDailyRent: number | null;
  setSearchFilters: (
    city: string,
    type: AccommodationType | "Any",
    duration?: StayDuration,
    area?: string,
  ) => void;
  setPriceFilters: (
    minMonthly: number | null,
    maxMonthly: number | null,
    minDaily: number | null,
    maxDaily: number | null,
  ) => void;
  resetPriceFilters: () => void;
  setSession: (accessToken: string, user: UserDto) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  toggleFavorite: (hostelId: string) => Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserDto | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [searchCity, setSearchCity] = useState("");
  const [searchArea, setSearchArea] = useState("");
  const [searchType, setSearchType] = useState<AccommodationType | "Any">("Any");
  const [searchDuration, setSearchDuration] = useState<StayDuration>("Monthly Stay");
  const [minMonthlyRent, setMinMonthlyRentState] = useState<number | null>(null);
  const [maxMonthlyRent, setMaxMonthlyRentState] = useState<number | null>(null);
  const [minDailyRent, setMinDailyRentState] = useState<number | null>(null);
  const [maxDailyRent, setMaxDailyRentState] = useState<number | null>(null);

  useEffect(() => {
    registerUnauthorizedHandler(() => {
      setAccessToken(null);
      setUser(null);
      queryClient.removeQueries({ queryKey: ["favorites"] });
      queryClient.removeQueries({ queryKey: ["owner"] });
      queryClient.removeQueries({ queryKey: ["my-bookings"] });
    });
    return () => registerUnauthorizedHandler(null);
  }, [queryClient]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const refreshed = await refreshSession();
        if (!active) return;
        if (refreshed?.user) {
          setUser(refreshed.user);
        }
      } finally {
        if (active) setAuthReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const favoritesQuery = useQuery({
    queryKey: ["favorites", user?.id],
    queryFn: listFavorites,
    enabled: Boolean(user && authReady),
    staleTime: 30_000,
  });

  const favoriteIds = useMemo(
    () => favoritesQuery.data?.hostel_ids ?? [],
    [favoritesQuery.data?.hostel_ids],
  );

  const setSession = useCallback(
    (accessToken: string, nextUser: UserDto) => {
      setAccessToken(accessToken);
      setUser(nextUser);
      void queryClient.invalidateQueries({ queryKey: ["favorites"] });
    },
    [queryClient],
  );

  const refreshUser = useCallback(async () => {
    const me = await fetchMe();
    setUser(me);
  }, []);

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
    queryClient.removeQueries({ queryKey: ["favorites"] });
    queryClient.removeQueries({ queryKey: ["owner"] });
    queryClient.removeQueries({ queryKey: ["my-bookings"] });
  }, [queryClient]);

  const toggleFavorite = useCallback(
    async (hostelId: string): Promise<boolean> => {
      if (!user) return false;
      const isSaved = favoriteIds.includes(hostelId);
      if (isSaved) {
        await removeFavorite(hostelId);
      } else {
        await addFavorite(hostelId);
      }
      await queryClient.invalidateQueries({ queryKey: ["favorites", user.id] });
      return !isSaved;
    },
    [favoriteIds, queryClient, user],
  );

  const setSearchFilters = useCallback(
    (city: string, type: AccommodationType | "Any", duration?: StayDuration, area?: string) => {
      setSearchCity(city);
      setSearchType(type);
      if (duration) {
        setSearchDuration(duration);
      }
      if (area !== undefined) {
        setSearchArea(area);
      } else if (!city) {
        setSearchArea("");
      }
    },
    [],
  );

  const setPriceFilters = useCallback(
    (minMonthly: number | null, maxMonthly: number | null, minDaily: number | null, maxDaily: number | null) => {
      setMinMonthlyRentState(minMonthly);
      setMaxMonthlyRentState(maxMonthly);
      setMinDailyRentState(minDaily);
      setMaxDailyRentState(maxDaily);
    },
    [],
  );

  const resetPriceFilters = useCallback(() => {
    setMinMonthlyRentState(null);
    setMaxMonthlyRentState(null);
    setMinDailyRentState(null);
    setMaxDailyRentState(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      isAuthenticated: Boolean(user),
      favoriteIds,
      searchCity,
      searchArea,
      searchType,
      searchDuration,
      minMonthlyRent,
      maxMonthlyRent,
      minDailyRent,
      maxDailyRent,
      setSearchFilters,
      setPriceFilters,
      resetPriceFilters,
      setSession,
      refreshUser,
      logout,
      toggleFavorite,
    }),
    [
      authReady,
      favoriteIds,
      logout,
      refreshUser,
      searchArea,
      searchCity,
      searchDuration,
      searchType,
      minMonthlyRent,
      maxMonthlyRent,
      minDailyRent,
      maxDailyRent,
      setSearchFilters,
      setPriceFilters,
      resetPriceFilters,
      setSession,
      toggleFavorite,
      user,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
