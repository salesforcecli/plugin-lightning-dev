/*
 * Copyright 2026, Salesforce, Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// Compile-time test, checked by `tsc -p ./test` (yarn test:compile). Contains no runtime tests.

import type { LwcModule, ApiVersion } from '../../src/shared/dependencyLoader.js';

type Satisfies<T extends U, U> = T;

// Fails to compile if a version in package.json apiVersionMetadata has no entry here,
// or if any entry's package exports do not satisfy LwcModule.
export type LwcDistModules = Satisfies<
  {
    '66.0': typeof import('@lwc/sfdx-local-dev-dist-66.0');
    '67.0': typeof import('@lwc/sfdx-local-dev-dist-67.0');
    '68.0': typeof import('@lwc/sfdx-local-dev-dist-68.0');
    '69.0': typeof import('@lwc/sfdx-local-dev-dist-69.0');
  },
  Record<ApiVersion, LwcModule>
>;
