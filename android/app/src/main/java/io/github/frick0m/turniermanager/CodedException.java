package io.github.frick0m.turniermanager;

import java.io.IOException;

/** Fehler mit einem Code aus web/platform/contract.js (PlatformErrorCode). */
final class CodedException extends IOException {

    final String code;

    CodedException(String code, String message) {
        super(message);
        this.code = code;
    }
}
