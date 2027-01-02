import type { Locale } from "@/i18n/config";
import { en, type HolidayDictionary } from "./en";
import { vi } from "./vi";
import { ru } from "./ru";
import { ko } from "./ko";
import { zh } from "./zh";

export type { HolidayCopy, HolidayDictionary } from "./en";

export const holidayDictionaries: Record<Locale, HolidayDictionary> = { vi, en, ru, ko, zh };
