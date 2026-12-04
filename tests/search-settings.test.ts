import {expect,test} from "bun:test";
import {searchMetadata} from "../src/lib/search-settings";
test("blank defaults preserve root metadata",()=>expect(searchMetadata({})).toEqual({}));
test("owner metadata and verification",()=>expect(searchMetadata({searchTitle:" Title ",googleVerification:"abc_1"})).toEqual({title:{absolute:"Title"},verification:{google:"abc_1"}}));
test("invalid verification omitted",()=>expect(searchMetadata({googleVerification:"<script>"})).toEqual({}));
