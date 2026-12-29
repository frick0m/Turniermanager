package io.github.frick0m.turniermanager;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Ein Bereich aus dem Range-Header, wie parseRangeHeader in electron/musicFolder.js. */
final class ByteRange {

    private static final Pattern HEADER = Pattern.compile("bytes=(\\d{0,18})-(\\d{0,18})");

    final long start;
    final long end;

    private ByteRange(long start, long end) {
        this.start = start;
        this.end = end;
    }

    /** @return Bereich oder null, wenn er ungültig ist */
    static ByteRange parse(String header, long size) {
        Matcher match = HEADER.matcher(header.trim());
        if (!match.matches()) return null;
        String first = match.group(1);
        String last = match.group(2);
        if (first.isEmpty() && last.isEmpty()) return null;
        long start;
        long end = size - 1;
        if (first.isEmpty()) {
            // „bytes=-500“: die letzten 500 Bytes
            start = Math.max(0, size - Long.parseLong(last));
        } else {
            start = Long.parseLong(first);
            if (!last.isEmpty()) end = Math.min(Long.parseLong(last), end);
        }
        return start < size && start <= end ? new ByteRange(start, end) : null;
    }
}
