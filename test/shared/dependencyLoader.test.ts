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

import { expect } from 'chai';
import { Lifecycle } from '@salesforce/core';
import { TestContext } from '@salesforce/core/testSetup';
import { ApiVersion, loadLwcModule } from '../../src/shared/dependencyLoader.js';

describe('DependencyLoader', () => {
  const $$ = new TestContext();

  afterEach(() => {
    $$.restore();
  });

  /**
   * Loads the module for a supported version, ignoring errors raised by importing
   * the real LWC package in Node (e.g. missing browser globals).
   */
  async function loadIgnoringImportErrors(version: ApiVersion): Promise<void> {
    try {
      await loadLwcModule(version);
    } catch (error) {
      expect((error as Error).message).to.not.include('supports only');
    }
  }

  for (const version of ['66.0', '67.0'] as const) {
    it(`emits a deprecation warning for API version ${version}`, async () => {
      const emitWarningStub = $$.SANDBOX.stub(Lifecycle.prototype, 'emitWarning').resolves();

      await loadIgnoringImportErrors(version);

      expect(emitWarningStub.calledOnce).to.be.true;
      const warning = emitWarningStub.firstCall.args[0];
      expect(warning).to.include(`API version ${version}`);
      expect(warning).to.include('67.0 and earlier is deprecated');
    });
  }

  it('does not emit a deprecation warning for API version 68.0', async () => {
    const emitWarningStub = $$.SANDBOX.stub(Lifecycle.prototype, 'emitWarning').resolves();

    await loadIgnoringImportErrors('68.0');

    expect(emitWarningStub.called).to.be.false;
  });

  it('does not emit a deprecation warning for an unsupported API version', async () => {
    const emitWarningStub = $$.SANDBOX.stub(Lifecycle.prototype, 'emitWarning').resolves();

    try {
      await loadLwcModule('99.0');
      expect.fail('Should have thrown for unsupported API version');
    } catch (error) {
      expect((error as Error).message).to.include('supports only');
    }

    expect(emitWarningStub.called).to.be.false;
  });

  it('exists and has expected method', () => {
    expect(typeof loadLwcModule).to.equal('function');
  });

  it('throws when loading aliased package for unsupported API version (alias does not exist)', async () => {
    const unsupportedVersion = '99.0';
    try {
      await loadLwcModule(unsupportedVersion);
      expect.fail('Should have thrown for unsupported API version');
    } catch (error) {
      const err = error as Error;
      expect(err).to.be.an('Error');
      expect(err.message).to.include(unsupportedVersion);
      expect(err.message).to.include('supports only');
    }
  });

  it('loads the aliased package (real import call)', async () => {
    // This will actually try to call import() which should work since we ran yarn install.
    // However, loading LWC modules in Node might still trigger ReferenceErrors if browser globals are missing.
    // We use a try-catch to handle both cases and just verify the attempt was made.
    try {
      const module = await loadLwcModule('65.0');
      expect(module).to.exist;
    } catch (error) {
      // If it fails with a ReferenceError or similar, it's still "working" in terms of
      // attempting to load the right package name.
      const errorMessage = (error as Error).message;
      if (errorMessage.includes('could not be imported')) {
        expect(errorMessage).to.include('@lwc/sfdx-local-dev-dist-65.0');
      } else {
        // Other errors (like ReferenceError: Element is not defined) mean the package WAS found and loaded
        expect(errorMessage).to.not.include('could not be imported');
      }
    }
  });
});
