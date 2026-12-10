import { describe, expect, it, jest } from "@jest/globals";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSaved } from "@app/storage";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

const readList = (raw: unknown) => (Array.isArray(raw) ? (raw as string[]) : []);

describe("useSaved", () => {
  it("保存済みの値を読み終えると loaded になる", async () => {
    await AsyncStorage.setItem("t/read", JSON.stringify(["a"]));
    const { result } = await renderHook(() => useSaved("t/read", readList));
    await waitFor(() => expect(result.current[2]).toBe(true));
    expect(result.current[0]).toEqual(["a"]);
  });

  it("読み終わる前に足した値は、保存済みの値に重ねる", async () => {
    // 読み込みを遅らせて、読み終わる前に書く
    jest
      .spyOn(AsyncStorage, "getItem")
      .mockImplementationOnce(
        () => new Promise((resolve) => setTimeout(() => resolve(JSON.stringify(["a"])), 50)),
      );
    const { result } = await renderHook(() => useSaved("t/early", readList));
    expect(result.current[2]).toBe(false);
    await act(async () => result.current[1]((cur: string[]) => [...cur, "b"]));
    await waitFor(() => expect(result.current[0]).toEqual(["a", "b"]));
    expect(JSON.parse((await AsyncStorage.getItem("t/early"))!)).toEqual(["a", "b"]);
  });

  it("同じキーを使う別の画面にも、更新が届く", async () => {
    const one = await renderHook(() => useSaved("t/shared", readList));
    const two = await renderHook(() => useSaved("t/shared", readList));
    await waitFor(() => expect(one.result.current[2]).toBe(true));
    await act(async () => one.result.current[1](["x"]));
    expect(two.result.current[0]).toEqual(["x"]);
  });
});
