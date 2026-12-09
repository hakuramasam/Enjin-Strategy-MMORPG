export class EnjinApiError extends Error {
  constructor(
    message: string,
    readonly graphqlErrors?: unknown[],
    readonly status?: number,
  ) {
    super(message);
    this.name = "EnjinApiError";
  }
}

export interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string; locations?: unknown; path?: string[] }[];
}

export class EnjinClient {
  constructor(
    private readonly graphqlUrl: string,
    private readonly apiToken: string,
  ) {}

  async request<TQuery, TVariables extends Record<string, unknown> = Record<string, unknown>>(
    query: string,
    variables: TVariables,
  ): Promise<TQuery> {
    if (!this.apiToken || this.apiToken === "YOUR_API_TOKEN") {
      throw new Error("ENJIN_API_TOKEN is not configured. Provide it via server-side environment only.");
    }

    const response = await fetch(this.graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiToken}`,
      },
      body: JSON.stringify({ query, variables }),
    });

    const status = response.status;
    if (status === 401 || status === 403) {
      throw new EnjinApiError(`Enjin Platform rejected the credential (HTTP ${status}).`, undefined, status);
    }
    if (status === 429) {
      throw new EnjinApiError("Enjin Platform rate limit reached (HTTP 429).", undefined, status);
    }

    let body: GraphQLResponse<TQuery>;
    try {
      body = (await response.json()) as GraphQLResponse<TQuery>;
    } catch {
      throw new EnjinApiError(`Enjin Platform returned a non-JSON response (HTTP ${status}).`, undefined, status);
    }

    if (!response.ok || body.errors?.length) {
      throw new EnjinApiError(
        `Enjin Platform GraphQL error: ${body.errors?.map((e) => e.message).join("; ") ?? `HTTP ${status}`}`,
        body.errors,
        status,
      );
    }

    if (!body.data) {
      throw new EnjinApiError("Enjin Platform returned no data.", body.errors, status);
    }
    return body.data;
  }
}
