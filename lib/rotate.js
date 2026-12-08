/**
 * Account rotation for model requests.
 *
 * The pool can hold several accounts, and only one of them serves a request at
 * a time. This adapter wraps the model adapter and, when a request fails before
 * the first chunk arrives, asks the pool for the next account and tries once
 * more. A request that already streamed something is never replayed: the bytes
 * left the plugin, so a second attempt would splice two answers together.
 */
import { LlmAdapter } from "@deepseek-ai/dsh-llm";

/**
 * @param inner - The adapter that actually talks to the gateway.
 * @param onFailure - Called with the error before any chunk was yielded.
 *   Returns whether another account may be tried.
 */
export class RotatingAdapter extends LlmAdapter {
	#inner;
	#onFailure;
	constructor(inner, onFailure) {
		super();
		this.#inner = inner;
		this.#onFailure = onFailure;
	}
	providerInfo(provider) {
		return this.#inner.providerInfo(provider);
	}
	providerRetryPolicy(provider) {
		return this.#inner.providerRetryPolicy(provider);
	}
	listModels(provider) {
		return this.#inner.listModels(provider);
	}
	resolveModel(provider, model, signal) {
		return this.#inner.resolveModel(provider, model, signal);
	}
	async prepareCall(provider, model, signal) {
		const prepared = await this.#inner.prepareCall(provider, model, signal);
		return {
			...prepared,
			stream: (options) => this.#rotating(() => this.#inner.prepareCall(provider, model, signal).then((next) => next.stream(options)))
		};
	}
	stream(options) {
		return this.#rotating(() => this.#inner.stream(options));
	}
	/**
	* Run one request, rotating on a failure that produced nothing.
	*
	* @param make - Builds the stream for whatever account is current at call time.
	*/
	#rotating(make) {
		const onFailure = this.#onFailure;
		return { async *[Symbol.asyncIterator]() {
			let served = 0;
			while (true) {
				let iterator;
				let yielded = 0;
				// Building the stream belongs inside the try: a missing credential or
				// a refused connection throws here, before any chunk exists, and that
				// is exactly the failure another account may not have.
				try {
					const stream = await make();
					iterator = stream[Symbol.asyncIterator]();
					while (true) {
						const step = await iterator.next();
						if (step.done === true) return;
						yielded += 1;
						yield step.value;
					}
				} catch (error) {
					if (yielded > 0) throw error;
					try {
						await iterator?.return?.();
					} catch {}
					if (served > 16) throw error;
					const rotate = await onFailure(error);
					if (rotate !== true) throw error;
					served += 1;
				}
			}
		} };
	}
}
