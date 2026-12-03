const mockGetParameter = jest.fn();

jest.mock("aws-sdk", () => ({
  __esModule: true,
  default: { SSM: jest.fn(() => ({ getParameter: mockGetParameter })) },
}));

import { loadSecrets } from "../../src/secrets";

const PARAMETER = "/trustvc/test/storage/test-secret";

const resolves = (Value: string) => ({
  promise: () => Promise.resolve({ Parameter: { Value } }),
});
const rejects = (error: Error) => ({ promise: () => Promise.reject(error) });

describe("secrets", () => {
  const previous = { ...process.env };

  beforeEach(() => mockGetParameter.mockReset());

  afterEach(() => {
    process.env = { ...previous };
  });

  describe("loadSecrets", () => {
    it("reads a configured parameter from SSM into the environment", async () => {
      process.env.TEST_SECRET_PARAM = PARAMETER;
      mockGetParameter.mockReturnValue(resolves("ssm-value"));
      await loadSecrets(["TEST_SECRET"]);
      expect(process.env.TEST_SECRET).toBe("ssm-value");
      expect(mockGetParameter).toHaveBeenCalledWith({
        Name: PARAMETER,
        WithDecryption: true,
      });
    });

    it("keeps the plain environment variable when no parameter is configured", async () => {
      process.env.TEST_SECRET = "plain-value";
      await loadSecrets(["TEST_SECRET"]);
      expect(process.env.TEST_SECRET).toBe("plain-value");
      expect(mockGetParameter).not.toHaveBeenCalled();
    });

    it("fails when a parameter can't be read", async () => {
      process.env.TEST_SECRET_PARAM = PARAMETER;
      mockGetParameter.mockReturnValue(rejects(new Error("ParameterNotFound")));
      await expect(loadSecrets(["TEST_SECRET"])).rejects.toThrow(
        "ParameterNotFound"
      );
      expect(process.env.TEST_SECRET).toBeUndefined();
    });
  });

  describe("loadSecretsOnce", () => {
    // a fresh module per test, so each test starts with nothing loaded
    const freshLoadSecretsOnce = (): ((names: string[]) => Promise<void>) => {
      let loadSecretsOnce: (names: string[]) => Promise<void> = () =>
        Promise.resolve();
      jest.isolateModules(() => {
        ({ loadSecretsOnce } = require("../../src/secrets"));
      });
      return loadSecretsOnce;
    };

    it("reads the parameters only once", async () => {
      const loadSecretsOnce = freshLoadSecretsOnce();
      process.env.TEST_SECRET_PARAM = PARAMETER;
      mockGetParameter.mockReturnValue(resolves("ssm-value"));
      await loadSecretsOnce(["TEST_SECRET"]);
      await loadSecretsOnce(["TEST_SECRET"]);
      expect(mockGetParameter).toHaveBeenCalledTimes(1);
      expect(process.env.TEST_SECRET).toBe("ssm-value");
    });

    it("tries again after a failed load", async () => {
      const loadSecretsOnce = freshLoadSecretsOnce();
      process.env.TEST_SECRET_PARAM = PARAMETER;
      mockGetParameter
        .mockReturnValueOnce(rejects(new Error("Rate exceeded")))
        .mockReturnValueOnce(resolves("ssm-value"));
      await expect(loadSecretsOnce(["TEST_SECRET"])).rejects.toThrow(
        "Rate exceeded"
      );
      await loadSecretsOnce(["TEST_SECRET"]);
      expect(mockGetParameter).toHaveBeenCalledTimes(2);
      expect(process.env.TEST_SECRET).toBe("ssm-value");
    });
  });
});
