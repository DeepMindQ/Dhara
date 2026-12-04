import {test,expect} from "bun:test";
import {adjustedBankCredit} from "../src/lib/server/settlement";
test("settlement uses inclusive fees and evidenced adjustment amounts in paise",()=>{
 expect(adjustedBankCredit(100000,2360,[{kind:"refund",amountPaise:20001},{kind:"debit",amountPaise:99},{kind:"credit",amountPaise:100}])).toBe(77640);
 expect(()=>adjustedBankCredit(100,10,[{kind:"refund",amountPaise:100}])).toThrow();
});
