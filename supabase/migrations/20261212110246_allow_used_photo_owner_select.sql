-- 사진을 삭제할 때 Storage API가 자기 사진을 찾을 수 있어야 한다.
create policy "회원은 자기 매물 사진 확인"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'used-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
