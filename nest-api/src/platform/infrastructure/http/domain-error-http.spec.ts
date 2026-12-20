import { toHttpException } from "@infrastructure/http/domain-error-http";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  ConflictError,
  ForbiddenError,
  InvalidInputError,
  NotFoundError,
  UnauthorizedError,
} from "@shared-kernel/domain-error";
import { ERROR_CODE, TransactionAborted } from "@shared-kernel/transaction-aborted";

describe("toHttpException", () => {
  it("answers each kind with the status the route used to throw", () => {
    expect(toHttpException(new NotFoundError("Group not found"))).toBeInstanceOf(NotFoundException);
    expect(toHttpException(new InvalidInputError("x"))).toBeInstanceOf(BadRequestException);
    expect(toHttpException(new ConflictError("x"))).toBeInstanceOf(ConflictException);
    expect(toHttpException(new ForbiddenError("x"))).toBeInstanceOf(ForbiddenException);
    expect(toHttpException(new UnauthorizedError("x"))).toBeInstanceOf(UnauthorizedException);
  });

  it("keeps the body word for word", () => {
    const translated = toHttpException(new NotFoundError("Group not found")) as NotFoundException;
    expect(translated.getResponse()).toEqual(new NotFoundException("Group not found").getResponse());
  });

  it("sends the details beside the message, as an object body did", () => {
    const translated = toHttpException(
      new ConflictError("Store already exists", { conflictID: "s-2" }),
    ) as ConflictException;
    expect(translated.getResponse()).toEqual(
      new ConflictException({ message: "Store already exists", conflictID: "s-2" }).getResponse(),
    );
  });

  it("answers a rolled-back transaction with a 409 the front recognises by its code (PFA-341)", () => {
    const translated = toHttpException(new TransactionAborted()) as ConflictException;
    expect(translated).toBeInstanceOf(ConflictException);
    expect(translated.getResponse()).toEqual({
      message: "Operation not completed, nothing was changed. Please try again.",
      code: ERROR_CODE.transactionAborted,
    });
  });

  it("leaves anything else alone", () => {
    const error = new Error("boom");
    expect(toHttpException(error)).toBe(error);
  });
});
