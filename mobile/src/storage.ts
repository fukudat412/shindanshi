// 解答記録を端末（AsyncStorage）に1つの JSON として残す
import AsyncStorage from "@react-native-async-storage/async-storage";
import { emptyRecords, parseRecords, type AppRecords } from "./records";

const KEY = "shindanshi-records";

export async function loadRecords(): Promise<AppRecords> {
  const text = await AsyncStorage.getItem(KEY);
  if (!text) return emptyRecords();
  try {
    return parseRecords(JSON.parse(text));
  } catch {
    return emptyRecords();
  }
}

export async function saveRecords(records: AppRecords): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(records));
}
