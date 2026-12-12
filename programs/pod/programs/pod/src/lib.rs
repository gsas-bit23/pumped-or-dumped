//! POD graduation calls (Solana devnet).
//!
//! A signed-in user calls a pump.fun token that is still on its bonding curve: PUMPED, DUMPED or
//! GRADUATES-WITHIN-30-MIN. The user signs and pays for the Call PDA; the POD attest authority co-signs to
//! vouch for the entry price (CoinGecko) and curve progress (Helius) at call time. Later the POD worker grades
//! the call from CoinGecko OHLCV and writes the result with `resolve_call` (attest authority only).
use anchor_lang::prelude::*;

declare_id!("Bk3Fef1cBh2CHMhmd31w5FXq2KiwwjEhmnoCm1NpkEQt");

pub const KIND_PUMPED: u8 = 0;
pub const KIND_DUMPED: u8 = 1;
pub const KIND_GRAD_30M: u8 = 2;
pub const STATUS_OPEN: u8 = 0;
/// Attestations older than this (seconds) are rejected.
pub const MAX_ATTEST_AGE: i64 = 120;

#[program]
pub mod pod {
    use super::*;

    /// One-time: the signer becomes the attest authority.
    pub fn init_config(ctx: Context<InitConfig>) -> Result<()> {
        let c = &mut ctx.accounts.config;
        c.authority = ctx.accounts.authority.key();
        c.calls = 0;
        c.resolved = 0;
        c.bump = ctx.bumps.config;
        Ok(())
    }

    /// User makes a call (user signs + pays; attest authority co-signs the entry data).
    pub fn make_call(
        ctx: Context<MakeCall>,
        mint: Pubkey,
        kind: u8,
        horizon_s: u32,
        entry_price_e12: u64,
        progress_bps: u16,
        attested_at: i64,
    ) -> Result<()> {
        require!(kind <= KIND_GRAD_30M, PodError::BadKind);
        require!(progress_bps < 10_000, PodError::AlreadyGraduated);
        require!(horizon_s > 0 && horizon_s <= 7 * 86_400, PodError::BadHorizon);
        let now = Clock::get()?;
        require!((now.unix_timestamp - attested_at).abs() <= MAX_ATTEST_AGE, PodError::StaleAttestation);
        let call = &mut ctx.accounts.call;
        call.caller = ctx.accounts.caller.key();
        call.mint = mint;
        call.kind = kind;
        call.horizon_s = horizon_s;
        call.created_at = now.unix_timestamp;
        call.created_slot = now.slot;
        call.entry_price_e12 = entry_price_e12;
        call.progress_bps = progress_bps;
        call.status = STATUS_OPEN;
        call.resolved_at = 0;
        call.exit_price_e12 = 0;
        call.ret_bps = 0;
        call.bump = ctx.bumps.call;
        ctx.accounts.config.calls += 1;
        Ok(())
    }

    /// Attest authority writes the graded result (1 = won, 2 = lost, 3 = void).
    pub fn resolve_call(ctx: Context<ResolveCall>, status: u8, exit_price_e12: u64, ret_bps: i32) -> Result<()> {
        require!((1..=3).contains(&status), PodError::BadStatus);
        let call = &mut ctx.accounts.call;
        require!(call.status == STATUS_OPEN, PodError::AlreadyResolved);
        call.status = status;
        call.exit_price_e12 = exit_price_e12;
        call.ret_bps = ret_bps;
        call.resolved_at = Clock::get()?.unix_timestamp;
        ctx.accounts.config.resolved += 1;
        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitConfig<'info> {
    #[account(init, payer = authority, space = 8 + Config::INIT_SPACE, seeds = [b"config"], bump)]
    pub config: Account<'info, Config>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(mint: Pubkey, kind: u8)]
pub struct MakeCall<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(
        init,
        payer = caller,
        space = 8 + Call::INIT_SPACE,
        seeds = [b"call", caller.key().as_ref(), mint.as_ref(), &[kind]],
        bump
    )]
    pub call: Account<'info, Call>,
    #[account(mut)]
    pub caller: Signer<'info>,
    /// POD attest authority vouching for entry price / progress.
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ResolveCall<'info> {
    #[account(mut, seeds = [b"config"], bump = config.bump, has_one = authority)]
    pub config: Account<'info, Config>,
    #[account(mut, seeds = [b"call", call.caller.as_ref(), call.mint.as_ref(), &[call.kind]], bump = call.bump)]
    pub call: Account<'info, Call>,
    pub authority: Signer<'info>,
}

#[account]
#[derive(InitSpace)]
pub struct Config {
    pub authority: Pubkey,
    pub calls: u64,
    pub resolved: u64,
    pub bump: u8,
}

/// Layout (read by web + worker): disc(8) caller(32) mint(32) kind(1) horizon_s(4) created_at(8) created_slot(8)
/// entry_price_e12(8) progress_bps(2) status(1) resolved_at(8) exit_price_e12(8) ret_bps(4) bump(1)
#[account]
#[derive(InitSpace)]
pub struct Call {
    pub caller: Pubkey,
    pub mint: Pubkey,
    pub kind: u8,
    pub horizon_s: u32,
    pub created_at: i64,
    pub created_slot: u64,
    pub entry_price_e12: u64,
    pub progress_bps: u16,
    pub status: u8,
    pub resolved_at: i64,
    pub exit_price_e12: u64,
    pub ret_bps: i32,
    pub bump: u8,
}

#[error_code]
pub enum PodError {
    #[msg("kind must be 0 (PUMPED), 1 (DUMPED) or 2 (GRAD_30M)")]
    BadKind,
    #[msg("token already graduated")]
    AlreadyGraduated,
    #[msg("bad horizon")]
    BadHorizon,
    #[msg("attestation too old")]
    StaleAttestation,
    #[msg("status must be 1..3")]
    BadStatus,
    #[msg("call already resolved")]
    AlreadyResolved,
}
