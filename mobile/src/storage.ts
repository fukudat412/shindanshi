// 解答記録を端末（AsyncStorage）に1つの JSON として残す
import AsyncStorage from "@react-native-async-storage/async-storage";
import { recordsFromStoredText, type AppRecords } from "./records";

const KEY = "shindanshi-records";

// 読めないときは例外を投げる（空の記録で上書きしないよう、呼ぶ側で止める）
export async function loadRecords(): Promise<AppRecords> {
  return recordsFromStoredText(await AsyncStorage.getItem(KEY));
}

export async function saveRecords(records: AppRecords): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(records));
}
