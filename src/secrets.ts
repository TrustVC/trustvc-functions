import AWS from "aws-sdk";

// For each NAME, the deployed stack sets NAME_PARAM to an SSM SecureString parameter, which is read
// with the function's IAM role into process.env.NAME, so the secret never appears in the function
// configuration. Without NAME_PARAM (local runs and tests) the plain NAME variable is used as is.
export const loadSecrets = async (names: string[]): Promise<void> => {
  const ssm = new AWS.SSM();
  await Promise.all(
    names.map(async (name) => {
      const parameterName = process.env[`${name}_PARAM`];
      if (!parameterName) return;
      const { Parameter } = await ssm
        .getParameter({ Name: parameterName, WithDecryption: true })
        .promise();
      if (!Parameter?.Value) {
        throw new Error(`SSM parameter ${parameterName} has no value`);
      }
      process.env[name] = Parameter.Value;
    })
  );
};

let loaded: Promise<void> | undefined;

// Loads the secrets once per container; a failed load is retried on the next request.
export const loadSecretsOnce = (names: string[]): Promise<void> => {
  loaded ??= loadSecrets(names).catch((error) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
};
